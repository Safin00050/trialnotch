import { sha256Hex } from "./hmac";
import { primusCredentials } from "./secrets";
import type { PrimusAttestationRecord, SourceProofRecord } from "./types";

type PrimusClient = {
  init: (
    appId: string,
    appSecret?: string,
    modeOrOptions?:
      | "auto"
      | "native"
      | "wasm"
      | { backend?: "auto" | "native" | "wasm"; concurrency?: number; logLevel?: "debug" | "info" | "perf" | "error" }
  ) => Promise<unknown>;
  generateRequestParams: (
    request: { url: string; method: string; header: Record<string, string>; body: string },
    responseResolves: { keyName: string; parsePath: string; parseType?: string }[],
    options?: { sslCipher?: string }
  ) => {
    setAttMode: (mode: { algorithmType: "proxytls"; resultType?: "plain" }) => void;
    setSslCipher: (cipher: string) => void;
  };
  startAttestation: (request: unknown, options?: { timeout?: number; proveLargeData?: boolean }) => Promise<Record<string, unknown>>;
  verifyAttestation: (attestation: Record<string, unknown>) => boolean;
  close: () => Promise<void>;
};

let clientPromise: Promise<PrimusClient> | null = null;

async function loadClient(): Promise<PrimusClient> {
  const creds = primusCredentials();
  if (!creds.live || !creds.appId || !creds.appSecret) {
    throw new Error("Primus credentials are not configured.");
  }
  if (!clientPromise) {
    clientPromise = (async () => {
      const mod = (await import("@primuslabs/zktls-core-sdk")) as { PrimusCoreTLS: new () => PrimusClient };
      const client = new mod.PrimusCoreTLS();
      await client.init(creds.appId!, creds.appSecret!, { backend: "wasm", concurrency: 2, logLevel: "error" });
      return client;
    })().catch((error) => {
      clientPromise = null;
      throw error;
    });
  }
  return clientPromise;
}

function asStringField(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asAttestation(raw: Record<string, unknown>): PrimusAttestationRecord {
  const request = (raw.request ?? {}) as Record<string, unknown>;
  const resolves = Array.isArray(raw.reponseResolve)
    ? raw.reponseResolve.map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        return {
          keyName: asStringField(rec.keyName),
          parseType: asStringField(rec.parseType),
          parsePath: asStringField(rec.parsePath),
        };
      })
    : [];
  const attestors = Array.isArray(raw.attestors)
    ? raw.attestors.map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        return { attestorAddr: String(rec.attestorAddr ?? ""), url: String(rec.url ?? "") };
      })
    : [];
  return {
    recipient: String(raw.recipient ?? ""),
    timestamp: Number(raw.timestamp ?? 0),
    data: typeof raw.data === "string" ? raw.data : JSON.stringify(raw.data ?? {}),
    signatures: Array.isArray(raw.signatures) ? raw.signatures.map((item) => String(item)) : [],
    attestors,
    requestUrl: String(request.url ?? ""),
    requestMethod: String(request.method ?? "GET"),
    request: {
      url: asStringField(request.url),
      header: asStringField(request.header),
      method: asStringField(request.method, "GET"),
      body: asStringField(request.body),
    },
    reponseResolve: resolves,
    attConditions: asStringField(raw.attConditions),
    additionParams: asStringField(raw.additionParams),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const EUROPE_PMC_SOURCE_LABEL = "EMBL EBI Europe PMC REST search, Primus zkTLS attested";

// ClinicalTrials.gov and the NCBI E-utilities hosts time out inside the Primus proxytls
// plain client, so the live attestation targets the official EMBL EBI Europe PMC search
// for the same NCT identifier. The attested request URL carries the NCT identifier, and
// the revealed fields tie the signed response back to that query.
export function buildEuropePmcAttestationUrl(nctId: string): string {
  return `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(nctId)}&format=json&pageSize=1`;
}

export interface EuropePmcCitation {
  queryString: string;
  hitCount: string;
  pmid: string;
  doi: string;
  title: string;
}

function readRevealed(data: string): EuropePmcCitation {
  const outer = JSON.parse(data) as Record<string, unknown>;
  const pick = (key: string) => {
    const v = outer[key];
    if (v === undefined || v === null) return "";
    return typeof v === "string" ? v : JSON.stringify(v);
  };
  return {
    queryString: pick("queryString"),
    hitCount: pick("hitCount"),
    pmid: pick("pmid"),
    doi: pick("doi"),
    title: pick("title"),
  };
}

export async function attestEuropePmcCitation(
  nctId: string
): Promise<{ proof: SourceProofRecord; citation: EuropePmcCitation }> {
  const client = await loadClient();
  const url = buildEuropePmcAttestationUrl(nctId);
  const request = { url, method: "GET", header: { Accept: "application/json" }, body: "" };
  const responseResolves = [
    { keyName: "queryString", parsePath: "$.request.queryString", parseType: "json" },
    { keyName: "hitCount", parsePath: "$.hitCount", parseType: "json" },
    { keyName: "pmid", parsePath: "$.resultList.result[0].pmid", parseType: "json" },
    { keyName: "doi", parsePath: "$.resultList.result[0].doi", parseType: "json" },
    { keyName: "title", parsePath: "$.resultList.result[0].title", parseType: "json" },
  ];

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const attRequest = client.generateRequestParams(request, responseResolves, {
        sslCipher: "ECDHE-RSA-AES128-GCM-SHA256",
      });
      attRequest.setAttMode({ algorithmType: "proxytls", resultType: "plain" });
      attRequest.setSslCipher("ECDHE-RSA-AES128-GCM-SHA256");

      const raw = await client.startAttestation(attRequest, { timeout: 60_000 });
      const verified = client.verifyAttestation(raw);
      if (!verified) {
        throw new Error("Primus signature verification failed for the Europe PMC citation search.");
      }
      const attestation = asAttestation(raw);
      const citation = readRevealed(attestation.data);
      if (citation.queryString.toUpperCase() !== nctId.toUpperCase()) {
        throw new Error("The attested Europe PMC query does not match the requested NCT identifier.");
      }
      return {
        citation,
        proof: {
          sourceLabel: EUROPE_PMC_SOURCE_LABEL,
          url,
          fetchedAt: new Date().toISOString(),
          httpStatus: 200,
          responseSha256: sha256Hex(attestation.data),
          mode: "live",
          primusVerified: true,
          attestation,
        },
      };
    } catch (error) {
      lastError = error;
      if (attempt < 2) await sleep(750 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Primus attestation failed for the Europe PMC citation search.");
}

export async function verifyPrimusRecord(attestation: PrimusAttestationRecord): Promise<boolean> {
  const creds = primusCredentials();
  if (!creds.live) return false;
  if (
    !Array.isArray(attestation.signatures) ||
    attestation.signatures.length === 0 ||
    !Array.isArray(attestation.reponseResolve) ||
    typeof attestation.attConditions !== "string" ||
    typeof attestation.additionParams !== "string" ||
    !attestation.request ||
    typeof attestation.request !== "object"
  ) {
    return false;
  }
  const client = await loadClient();
  try {
    return client.verifyAttestation({
      recipient: attestation.recipient,
      request: {
        url: attestation.request.url,
        header: attestation.request.header,
        method: attestation.request.method,
        body: attestation.request.body,
      },
      reponseResolve: attestation.reponseResolve,
      data: attestation.data,
      attConditions: attestation.attConditions,
      timestamp: attestation.timestamp,
      additionParams: attestation.additionParams,
      attestors: attestation.attestors,
      signatures: attestation.signatures,
    });
  } catch {
    return false;
  }
}
