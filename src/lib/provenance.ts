import crypto from "crypto";
import { buildClinicalTrialsUrl, buildComparisonSummary, fetchClinicalStudy } from "./clinicaltrials";
import { canonicalJson, sha256Hex, signHmacHex, verifyHmacHex } from "./hmac";
import { attestEuropePmcCitation, verifyPrimusRecord } from "./primus";
import { normalizeNctId } from "./sanitize";
import { primusCredentials } from "./secrets";
import { saveReceipt } from "./store";
import type {
  ClinicalStudySnapshot,
  SignedTrialnotchReceipt,
  SourceProofRecord,
  TrialnotchReceiptPayload,
  VerificationResult,
} from "./types";

function makeReceiptId(prefix: "TNP" | "TNC"): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}${y}${m}${d}${rand}`;
}

async function fetchOrAttestStudy(rawNctId: string): Promise<{
  snapshot: ClinicalStudySnapshot;
  proof: SourceProofRecord;
}> {
  const nctId = normalizeNctId(rawNctId);
  if (!nctId) {
    throw new Error("Please enter a valid NCT identifier such as NCT04368728.");
  }
  const creds = primusCredentials();
  const url = buildClinicalTrialsUrl(nctId);

  if (creds.live) {
    // The protocol display comes from the official NIH ClinicalTrials.gov record. The
    // Primus zkTLS attestation covers the Europe PMC citation search for the same NCT id.
    const [full, attested] = await Promise.all([fetchClinicalStudy(nctId), attestEuropePmcCitation(nctId)]);
    return { snapshot: full.snapshot, proof: attested.proof };
  }

  const { snapshot, rawBody, httpStatus } = await fetchClinicalStudy(nctId);
  const proof: SourceProofRecord = {
    sourceLabel: "NIH ClinicalTrials.gov REST v2 (preview, not Primus attested)",
    url,
    fetchedAt: new Date().toISOString(),
    httpStatus,
    responseSha256: sha256Hex(rawBody),
    mode: "preview",
    primusVerified: false,
  };
  return { snapshot, proof };
}

function signPayload(payload: TrialnotchReceiptPayload): SignedTrialnotchReceipt {
  const canonical = canonicalJson(payload);
  const digestSha256 = sha256Hex(canonical);
  const hmacSignature = signHmacHex(digestSha256);
  return { payload, digestSha256, hmacSignature };
}

export async function sealProtocolReceipt(rawNctId: string): Promise<SignedTrialnotchReceipt> {
  const creds = primusCredentials();
  const { snapshot, proof } = await fetchOrAttestStudy(rawNctId);
  const payload: TrialnotchReceiptPayload = {
    id: makeReceiptId("TNP"),
    kind: "protocol",
    mode: creds.live ? "live" : "preview",
    issuedAt: new Date().toISOString(),
    primaryStudy: snapshot,
    proofs: [proof],
  };
  const signed = signPayload(payload);
  await saveReceipt(signed);
  return signed;
}

export async function sealComparisonReceipt(
  rawNctIdA: string,
  rawNctIdB: string
): Promise<SignedTrialnotchReceipt> {
  const creds = primusCredentials();
  const [resA, resB] = await Promise.all([
    fetchOrAttestStudy(rawNctIdA),
    fetchOrAttestStudy(rawNctIdB),
  ]);
  const payload: TrialnotchReceiptPayload = {
    id: makeReceiptId("TNC"),
    kind: "comparison",
    mode: creds.live ? "live" : "preview",
    issuedAt: new Date().toISOString(),
    primaryStudy: resA.snapshot,
    secondaryStudy: resB.snapshot,
    comparison: buildComparisonSummary(resA.snapshot, resB.snapshot),
    proofs: [resA.proof, resB.proof],
  };
  const signed = signPayload(payload);
  await saveReceipt(signed);
  return signed;
}

export async function verifyTrialnotchReceipt(input: unknown): Promise<VerificationResult> {
  const rec = (input ?? {}) as Partial<SignedTrialnotchReceipt>;
  const structureValid = Boolean(
    rec &&
      rec.payload &&
      typeof rec.payload.id === "string" &&
      typeof rec.payload.issuedAt === "string" &&
      rec.payload.primaryStudy &&
      typeof rec.digestSha256 === "string" &&
      typeof rec.hmacSignature === "string" &&
      Array.isArray(rec.payload.proofs)
  );

  if (!structureValid || !rec.payload || !rec.digestSha256 || !rec.hmacSignature) {
    return {
      valid: false,
      reason: "Receipt structure is incomplete or malformed.",
      checks: {
        structureValid: false,
        digestMatch: false,
        hmacValid: false,
        primusChecked: false,
        primusVerified: false,
      },
    };
  }

  const recomputedDigest = sha256Hex(canonicalJson(rec.payload));
  const digestMatch = recomputedDigest === rec.digestSha256;
  const hmacValid = digestMatch && verifyHmacHex(rec.digestSha256, rec.hmacSignature);

  let primusChecked = false;
  let primusVerified = false;

  if (rec.payload.mode === "live") {
    primusChecked = true;
    const liveProofs = rec.payload.proofs.filter((p) => p.attestation);
    if (liveProofs.length > 0) {
      const results = await Promise.all(liveProofs.map((p) => verifyPrimusRecord(p.attestation!)));
      primusVerified = results.every(Boolean);
    }
  }

  const valid =
    structureValid &&
    digestMatch &&
    hmacValid &&
    (rec.payload.mode === "live" ? primusVerified : true);

  let reason = "Authentic Proof. This cryptographic dossier matches its sealed digest and signature.";
  if (!digestMatch) {
    reason = "Tamper Detected. The protocol payload no longer matches its sealed SHA256 digest.";
  } else if (!hmacValid) {
    reason = "Tamper Detected. The cryptographic signature does not match this dossier.";
  } else if (rec.payload.mode === "live" && !primusVerified) {
    reason = "Primus zkTLS attestation signature could not be verified.";
  } else if (rec.payload.mode === "preview") {
    reason = "Authentic Proof. This Preview Mode dossier matches its SHA256 digest and HMAC signature with zero tampering.";
  }

  return {
    valid,
    reason,
    receipt: rec as SignedTrialnotchReceipt,
    checks: {
      structureValid,
      digestMatch,
      hmacValid,
      primusChecked,
      primusVerified,
    },
  };
}
