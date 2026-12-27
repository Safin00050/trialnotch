"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { computeDriftReport } from "@/lib/clinicaltrials";
import { formatIsoTimestamp } from "@/lib/sanitize";
import type {
  ClinicalStudySnapshot,
  DriftReport,
  SignedTrialnotchReceipt,
  VerificationResult,
} from "@/lib/types";

interface ReceiptVerifierProps {
  receipt: SignedTrialnotchReceipt;
  initialVerification: VerificationResult;
}

export function ReceiptVerifierClient({
  receipt,
  initialVerification,
}: ReceiptVerifierProps) {
  const [verification, setVerification] = useState<VerificationResult>(initialVerification);
  const [tamperTested, setTamperTested] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [checkingDrift, setCheckingDrift] = useState(false);
  const [driftReport, setDriftReport] = useState<DriftReport | null>(null);

  const { payload } = receipt;
  const study = payload.primaryStudy;
  const secondary = payload.secondaryStudy;

  const handleTestTamper = async () => {
    setVerifying(true);
    try {
      const tampered: SignedTrialnotchReceipt = JSON.parse(JSON.stringify(receipt));
      tampered.payload.primaryStudy.enrollmentCount =
        (tampered.payload.primaryStudy.enrollmentCount ?? 100) + 9999;
      tampered.payload.primaryStudy.overallStatus = "Altered Status";
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt: tampered }),
      });
      const data = (await res.json()) as VerificationResult;
      setVerification(data);
      setTamperTested(true);
    } finally {
      setVerifying(false);
    }
  };

  const handleRestoreOriginal = async () => {
    setVerifying(true);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt }),
      });
      const data = (await res.json()) as VerificationResult;
      setVerification(data);
      setTamperTested(false);
    } finally {
      setVerifying(false);
    }
  };

  const handleDriftCheck = async () => {
    setCheckingDrift(true);
    try {
      const res = await fetch(`/api/study?nct=${encodeURIComponent(study.nctId)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { study?: ClinicalStudySnapshot };
      if (res.ok && data.study) {
        setDriftReport(computeDriftReport(study, data.study));
      }
    } finally {
      setCheckingDrift(false);
    }
  };

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B4C6D8] hover:text-[#F3F1EC]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Trialnotch</span>
        </Link>

        <button
          type="button"
          onClick={copyShareUrl}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#335374] bg-[#243E59] px-3.5 py-2 text-xs font-semibold text-[#F3F1EC] hover:bg-[#2C4B6B]"
        >
          {copiedLink ? <Check className="h-3.5 w-3.5 text-[#7AD1A6]" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
          <span>{copiedLink ? "Link Copied" : "Copy Verification Link"}</span>
        </button>
      </div>

      {/* Verification Banner */}
      <section
        className={`rounded-3xl border p-6 sm:p-8 ${
          verification.valid
            ? "border-[#2E614E] bg-[#1C3B31]"
            : "border-[#595285] bg-[#27243D]"
        }`}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            {verification.valid ? (
              <ShieldCheck className="mt-0.5 h-8 w-8 shrink-0 text-[#7AD1A6]" />
            ) : (
              <ShieldAlert className="mt-0.5 h-8 w-8 shrink-0 text-[#7BB8EC]" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#D5E2EE]">
                  {payload.id}
                </span>
                <span className="rounded-full border border-[#314E6C] bg-[#16283B] px-2.5 py-0.5 text-xs font-medium text-[#D5E2EE]">
                  {payload.mode === "live" ? "Live Primus zkTLS" : "Preview Mode"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    verification.valid
                      ? "bg-[#7AD1A6] text-[#0F1D2B]"
                      : "bg-[#C9C2F2] text-[#0F1D2B]"
                  }`}
                >
                  {verification.valid ? "valid: true" : "valid: false"}
                </span>
              </div>
              <h1 className="mt-2 font-serif text-2xl font-semibold text-[#F3F1EC] sm:text-3xl">
                {verification.valid ? "Authentic Clinical Trial Record" : "Tamper Detected in Record"}
              </h1>
              <p className="mt-1.5 text-sm text-[#D5E2EE]">{verification.reason}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {!tamperTested ? (
              <button
                type="button"
                onClick={handleTestTamper}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#335374] bg-[#16283B] px-4 py-2 text-xs font-semibold text-[#F3F1EC] transition-colors hover:bg-[#243E59] disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-[#7BB8EC]" />
                )}
                <span>Test Tamper Detection</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRestoreOriginal}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E95D6] disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>Restore Original Dossier</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Structure Valid", verification.checks.structureValid],
            ["SHA256 Digest Match", verification.checks.digestMatch],
            ["HMAC Signature Valid", verification.checks.hmacValid],
            [
              "Primus zkTLS Check",
              verification.checks.primusChecked ? verification.checks.primusVerified : null,
            ],
          ].map(([label, ok]) => (
            <div key={String(label)} className="rounded-xl border border-[#29435E] bg-[#132436] px-3.5 py-2.5 text-xs">
              <div className="text-[#839AB2]">{label}</div>
              <div
                className={`mt-1 font-semibold ${
                  ok === true
                    ? "text-[#7AD1A6]"
                    : ok === false
                    ? "text-[#7BB8EC]"
                    : "text-[#D5E2EE]"
                }`}
              >
                {ok === true ? "Passed" : ok === false ? "Failed" : "Preview Mode"}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sealed Protocol Details */}
      <section className="mt-6 tn-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#29435E] pb-5">
          <div>
            <div className="font-mono text-xs font-semibold text-[#7BB8EC]">
              {study.nctId}
              {secondary ? ` vs ${secondary.nctId}` : ""}
            </div>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#F3F1EC]">
              {study.briefTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleDriftCheck}
            disabled={checkingDrift}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#335374] bg-[#243E59] px-4 py-2 text-xs font-semibold text-[#F3F1EC] hover:bg-[#2C4B6B]"
          >
            {checkingDrift ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Activity className="h-3.5 w-3.5 text-[#7BB8EC]" />
            )}
            <span>Check Live NIH Changes</span>
          </button>
        </div>

        {driftReport && (
          <div className="mt-5 rounded-2xl border border-[#29435E] bg-[#1B3046] p-4">
            <div className="text-sm font-semibold text-[#F3F1EC]">
              Live NIH Comparison:{" "}
              <span className={driftReport.hasDrift ? "text-[#7BB8EC]" : "text-[#7AD1A6]"}>
                {driftReport.hasDrift
                  ? `${driftReport.changeCount} Fields Changed`
                  : "No Changes Since Sealing"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {driftReport.fields.map((f) => (
                <div key={f.field} className="rounded-xl border border-[#29435E] bg-[#132436] p-3 text-xs">
                  <div className="font-semibold text-[#F3F1EC]">{f.field}</div>
                  <div className="mt-1 text-[#839AB2]">Sealed: {f.sealedValue}</div>
                  <div className="text-[#D5E2EE]">Live: {f.liveValue}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
            <dt className="text-xs text-[#839AB2]">Phase</dt>
            <dd className="mt-1 font-semibold text-[#F3F1EC]">{study.phases.join(", ")}</dd>
          </div>
          <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
            <dt className="text-xs text-[#839AB2]">Status</dt>
            <dd className="mt-1 font-semibold text-[#F3F1EC]">{study.overallStatus}</dd>
          </div>
          <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
            <dt className="text-xs text-[#839AB2]">Enrollment</dt>
            <dd className="mt-1 font-semibold text-[#F3F1EC]">
              {study.enrollmentCount !== null
                ? `${study.enrollmentCount.toLocaleString()} (${study.enrollmentType})`
                : "Not Reported"}
            </dd>
          </div>
          <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
            <dt className="text-xs text-[#839AB2]">Lead Sponsor</dt>
            <dd className="mt-1 font-semibold text-[#F3F1EC]">{study.leadSponsor}</dd>
          </div>
        </dl>

        {secondary && (
          <div className="mt-6 rounded-2xl border border-[#29435E] bg-[#1B3046] p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#7BB8EC]">
              Compared Study B ({secondary.nctId})
            </div>
            <div className="mt-1 font-serif text-lg font-semibold text-[#F3F1EC]">
              {secondary.briefTitle}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#B4C6D8]">
              <span>Phase: {secondary.phases.join(", ")}</span>
              <span>Status: {secondary.overallStatus}</span>
              <span>
                Enrollment:{" "}
                {secondary.enrollmentCount !== null
                  ? secondary.enrollmentCount.toLocaleString()
                  : "Not Reported"}
              </span>
              <span>Sponsor: {secondary.leadSponsor}</span>
            </div>
          </div>
        )}

        <div className="mt-6 rounded-2xl border border-[#2D4966] bg-[#0D1926] p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
            Proof Details
          </h3>
          <dl className="mt-3 space-y-2.5 font-mono text-xs text-[#B4C6D8]">
            <div>
              <dt className="font-sans text-[11px] font-semibold uppercase text-[#839AB2]">
                Issued At
              </dt>
              <dd className="mt-0.5 font-sans text-sm text-[#F3F1EC]">
                {formatIsoTimestamp(payload.issuedAt)}
              </dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] font-semibold uppercase text-[#839AB2]">
                SHA256 Digest
              </dt>
              <dd className="mt-0.5 break-all text-[#EDF2F7]">{receipt.digestSha256}</dd>
            </div>
            <div>
              <dt className="font-sans text-[11px] font-semibold uppercase text-[#839AB2]">
                HMAC Signature
              </dt>
              <dd className="mt-0.5 break-all text-[#EDF2F7]">{receipt.hmacSignature}</dd>
            </div>
            {payload.proofs.map((proof, idx) => (
              <div key={`${idx}-${proof.url}`}>
                <dt className="font-sans text-[11px] font-semibold uppercase text-[#839AB2]">
                  Source {idx + 1} ({proof.sourceLabel})
                </dt>
                <dd className="mt-0.5 break-all text-[#7BB8EC]">{proof.url}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
