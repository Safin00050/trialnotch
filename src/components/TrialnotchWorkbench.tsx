"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileCheck2,
  Globe2,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  COMPARISON_PRESETS,
  LANDMARK_TRIALS,
  buildComparisonSummary,
  computeDriftReport,
} from "@/lib/clinicaltrials";
import { formatIsoTimestamp } from "@/lib/sanitize";
import type {
  ClinicalStudySnapshot,
  DriftReport,
  LedgerEntry,
  SignedTrialnotchReceipt,
} from "@/lib/types";

interface WorkbenchProps {
  mode: "live" | "preview";
  initialStudy: ClinicalStudySnapshot;
  initialCompareA: ClinicalStudySnapshot;
  initialCompareB: ClinicalStudySnapshot;
  initialLedger: LedgerEntry[];
}

type ActiveTab = "protocol" | "comparator" | "citation";
type CitationFormat = "ama" | "bibtex" | "memo" | "certificate";

const ROTATING_WORDS = ["proof", "receipts", "history", "records", "citations"];
const PHASE_STEPS = [
  { step: 0, label: "Preclinical" },
  { step: 1, label: "Phase 1" },
  { step: 2, label: "Phase 2" },
  { step: 3, label: "Phase 3" },
  { step: 4, label: "Phase 4" },
];

function statusPillClasses(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === "completed") {
    return "border-[#2E614E] bg-[#1C3B31] text-[#7AD1A6]";
  }
  return "border-[#314E6C] bg-[#20374F] text-[#D5E2EE]";
}

function domainIconForStudy(nctId: string): string | null {
  const match = LANDMARK_TRIALS.find((t) => t.nctId === nctId);
  return match ? match.icon : null;
}

export function TrialnotchWorkbench({
  mode,
  initialStudy,
  initialCompareA,
  initialCompareB,
  initialLedger,
}: WorkbenchProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("protocol");
  const [wordIndex, setWordIndex] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  // Module 01 state
  const [nctInput, setNctInput] = useState(initialStudy.nctId);
  const [study, setStudy] = useState<ClinicalStudySnapshot>(initialStudy);
  const [loadingStudy, setLoadingStudy] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [sealingProtocol, setSealingProtocol] = useState(false);
  const [sealedProtocolReceipt, setSealedProtocolReceipt] =
    useState<SignedTrialnotchReceipt | null>(null);

  // Module 02 state
  const [nctInputA, setNctInputA] = useState(initialCompareA.nctId);
  const [nctInputB, setNctInputB] = useState(initialCompareB.nctId);
  const [compareA, setCompareA] = useState<ClinicalStudySnapshot>(initialCompareA);
  const [compareB, setCompareB] = useState<ClinicalStudySnapshot>(initialCompareB);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [sealingComparison, setSealingComparison] = useState(false);
  const [sealedComparisonReceipt, setSealedComparisonReceipt] =
    useState<SignedTrialnotchReceipt | null>(null);

  // Drift check state
  const [checkingDrift, setCheckingDrift] = useState(false);
  const [driftReport, setDriftReport] = useState<DriftReport | null>(null);
  const [driftError, setDriftError] = useState<string | null>(null);

  // Module 03 state
  const [citationTab, setCitationTab] = useState<CitationFormat>("ama");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Ledger state
  const [ledger, setLedger] = useState<LedgerEntry[]>(initialLedger);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshLedger = useCallback(async () => {
    try {
      const res = await fetch("/api/ledger?limit=8", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { entries?: LedgerEntry[] };
        if (Array.isArray(data.entries)) setLedger(data.entries);
      }
    } catch {
      // ignore ledger refresh errors
    }
  }, []);

  const loadStudyByNct = useCallback(async (rawNct: string) => {
    setLoadingStudy(true);
    setStudyError(null);
    setDriftReport(null);
    try {
      const res = await fetch(`/api/study?nct=${encodeURIComponent(rawNct.trim())}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        study?: ClinicalStudySnapshot;
        error?: string;
      };
      if (!res.ok || !data.study) {
        throw new Error(data.error || "Could not load this NIH clinical study.");
      }
      setStudy(data.study);
      setNctInput(data.study.nctId);
      setSealedProtocolReceipt(null);
    } catch (err) {
      setStudyError(err instanceof Error ? err.message : "Could not fetch clinical study.");
    } finally {
      setLoadingStudy(false);
    }
  }, []);

  const handleSealProtocol = useCallback(async () => {
    setSealingProtocol(true);
    setStudyError(null);
    try {
      const res = await fetch("/api/attest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "protocol", nctId: study.nctId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        receipt?: SignedTrialnotchReceipt;
        error?: string;
      };
      if (!res.ok || !data.receipt) {
        throw new Error(data.error || "Failed to seal protocol record.");
      }
      setSealedProtocolReceipt(data.receipt);
      setStudy(data.receipt.payload.primaryStudy);
      await refreshLedger();
    } catch (err) {
      setStudyError(err instanceof Error ? err.message : "Sealing failed.");
    } finally {
      setSealingProtocol(false);
    }
  }, [study.nctId, refreshLedger]);

  const loadComparisonPair = useCallback(async (idA: string, idB: string) => {
    setLoadingCompare(true);
    setCompareError(null);
    try {
      const [resA, resB] = await Promise.all([
        fetch(`/api/study?nct=${encodeURIComponent(idA.trim())}`, { cache: "no-store" }),
        fetch(`/api/study?nct=${encodeURIComponent(idB.trim())}`, { cache: "no-store" }),
      ]);
      const [dataA, dataB] = (await Promise.all([resA.json(), resB.json()])) as [
        { study?: ClinicalStudySnapshot; error?: string },
        { study?: ClinicalStudySnapshot; error?: string },
      ];
      if (!resA.ok || !dataA.study) {
        throw new Error(dataA.error || `Could not load ${idA}.`);
      }
      if (!resB.ok || !dataB.study) {
        throw new Error(dataB.error || `Could not load ${idB}.`);
      }
      setCompareA(dataA.study);
      setCompareB(dataB.study);
      setNctInputA(dataA.study.nctId);
      setNctInputB(dataB.study.nctId);
      setSealedComparisonReceipt(null);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : "Could not load comparison studies.");
    } finally {
      setLoadingCompare(false);
    }
  }, []);

  const handleSealComparison = useCallback(async () => {
    setSealingComparison(true);
    setCompareError(null);
    try {
      const res = await fetch("/api/attest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "comparison",
          nctIdA: compareA.nctId,
          nctIdB: compareB.nctId,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        receipt?: SignedTrialnotchReceipt;
        error?: string;
      };
      if (!res.ok || !data.receipt) {
        throw new Error(data.error || "Failed to seal comparison record.");
      }
      setSealedComparisonReceipt(data.receipt);
      await refreshLedger();
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : "Comparison seal failed.");
    } finally {
      setSealingComparison(false);
    }
  }, [compareA.nctId, compareB.nctId, refreshLedger]);

  const handleRunDriftCheck = useCallback(async (targetStudy: ClinicalStudySnapshot) => {
    setCheckingDrift(true);
    setDriftError(null);
    try {
      const res = await fetch(`/api/study?nct=${encodeURIComponent(targetStudy.nctId)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { study?: ClinicalStudySnapshot; error?: string };
      if (!res.ok || !data.study) {
        throw new Error(data.error || "Live NIH lookup failed.");
      }
      setDriftReport(computeDriftReport(targetStudy, data.study));
    } catch (err) {
      setDriftError(err instanceof Error ? err.message : "Live drift check failed.");
    } finally {
      setCheckingDrift(false);
    }
  }, []);

  const comparisonSummary = useMemo(
    () => buildComparisonSummary(compareA, compareB),
    [compareA, compareB]
  );

  const activeReceiptId = sealedProtocolReceipt?.payload.id ?? "UNSEALEDSNAPSHOT";
  const activeDigest =
    sealedProtocolReceipt?.digestSha256 ??
    "Seal this study in Protocol Record to generate a verified SHA256 digest";
  const verificationUrl = sealedProtocolReceipt
    ? `/r/${sealedProtocolReceipt.payload.id}`
    : study.sourceUrl;

  const amaCitation = useMemo(() => {
    const year = study.rawStartDate.slice(0, 4) || "2026";
    const proofPart = sealedProtocolReceipt
      ? `Trialnotch Record ${sealedProtocolReceipt.payload.id} (SHA256 ${sealedProtocolReceipt.digestSha256.slice(0, 20)}).`
      : "Live NIH ClinicalTrials.gov study record via Trialnotch.";
    return `${study.leadSponsor}. ${study.briefTitle}. ClinicalTrials.gov Identifier: ${study.nctId}. ${study.phases.join(", ")}. Status: ${study.overallStatus}. Started ${study.startDate}. Accessed ${year}. ${proofPart}`;
  }, [study, sealedProtocolReceipt]);

  const bibtexCitation = useMemo(() => {
    const year = study.rawStartDate.slice(0, 4) || "2026";
    const note = sealedProtocolReceipt
      ? `Trialnotch Record ${sealedProtocolReceipt.payload.id}, SHA256 ${sealedProtocolReceipt.digestSha256.slice(0, 24)}`
      : `NIH ClinicalTrials.gov Study ${study.nctId}`;
    return [
      `@misc{trialnotch${study.nctId},`,
      `  author = {${study.leadSponsor}},`,
      `  title = {${study.briefTitle}},`,
      `  howpublished = {NIH ClinicalTrials.gov Identifier ${study.nctId}},`,
      `  year = {${year}},`,
      `  note = {${note}}`,
      `}`,
    ].join("\n");
  }, [study, sealedProtocolReceipt]);

  const regulatoryMemo = useMemo(() => {
    const lines = [
      "TRIALNOTCH COMPLIANCE SUMMARY",
      `Registry Identifier: ${study.nctId}`,
      `Lead Sponsor: ${study.leadSponsor} (${study.sponsorClass})`,
      `Study Title: ${study.briefTitle}`,
      `Phase & Status: ${study.phases.join(", ")} | ${study.overallStatus}`,
      `Enrollment: ${study.enrollmentCount !== null ? study.enrollmentCount.toLocaleString() : "Not Reported"} (${study.enrollmentType})`,
      `Study Design: ${study.studyType}, ${study.allocation}, ${study.masking}`,
      `Primary Endpoint: ${study.primaryOutcomes[0]?.measure ?? "Not Reported"}`,
      `Official Source: ${study.sourceUrl}`,
      sealedProtocolReceipt
        ? `Sealed Record ID: ${sealedProtocolReceipt.payload.id} (${sealedProtocolReceipt.payload.mode === "live" ? "Live Primus zkTLS" : "Preview Mode"})`
        : "Seal Status: Live Snapshot (Seal in Protocol Record for Cryptographic Receipt)",
      sealedProtocolReceipt
        ? `SHA256 Digest: ${sealedProtocolReceipt.digestSha256}`
        : "SHA256 Digest: Pending Seal",
    ];
    return lines.join("\n");
  }, [study, sealedProtocolReceipt]);

  const copyText = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 10, y: ny * 8 });
  };

  const studyDomainIcon = domainIconForStudy(study.nctId);

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      {/* Editorial Maritime Clinical Hero */}
      <section
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setParallax({ x: 0, y: 0 })}
        className="tn-card relative overflow-hidden rounded-3xl px-6 py-10 sm:px-10 lg:px-12 lg:py-12"
      >
        {/* Subtle neutral architectural ring in background */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-64 w-64 opacity-20 tn-float-slow"
          viewBox="0 0 240 240"
          fill="none"
        >
          <circle cx="120" cy="120" r="88" stroke="#3B82C4" strokeWidth="1" strokeDasharray="3 6" />
          <circle cx="120" cy="120" r="52" stroke="#839AB2" strokeWidth="1" />
        </svg>

        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#314E6C] bg-[#20374F] px-3 py-1 text-xs font-medium text-[#D5E2EE]">
              <img
                src="/icons/nih-mark.svg"
                alt="NIH ClinicalTrials.gov"
                width={16}
                height={16}
                className="h-4 w-4 rounded-sm"
              />
              <span>Live NIH ClinicalTrials.gov REST v2 Data</span>
            </div>

            <h1 className="mt-5 font-serif text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-[#F4F1EA] sm:text-5xl lg:text-[54px]">
              Verify official NIH clinical trial records with cryptographic{" "}
              <span
                key={wordIndex}
                className="tn-word-reveal inline-block italic text-[#F4F1EA]"
              >
                {ROTATING_WORDS[wordIndex]}
              </span>
              .
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B8C7D9] sm:text-lg">
              Trialnotch fetches live study records from NIH ClinicalTrials.gov and seals a Primus
              zkTLS attestation of the matching EMBL EBI Europe PMC citation search for the same NCT
              identifier. It also compares two studies side by side and exports ready to use
              citations.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("protocol");
                  document.getElementById("workbench")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3B82C4] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#4E95D6]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Inspect &amp; Seal Study</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("comparator");
                  document.getElementById("workbench")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#335374] bg-[#243E59] px-5 py-3 text-sm font-semibold text-[#F4F1EA] transition-colors hover:bg-[#2C4B6B]"
              >
                <Scale className="h-4 w-4 text-[#7BB8EC]" />
                <span>Compare Two Trials</span>
              </button>
            </div>
          </div>

          {/* Right Mouse Parallax Active Study Card */}
          <div className="lg:col-span-5">
            <div
              style={{
                transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)`,
                transition: "transform 180ms ease-out",
              }}
              className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-6 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#29435E] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#314E6C] bg-[#20374F]">
                    <img
                      src={studyDomainIcon ?? "/icons/nih-mark.svg"}
                      alt="Study domain icon"
                      width={18}
                      height={18}
                      className="h-4.5 w-4.5 shrink-0 object-contain"
                    />
                  </span>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[#839AB2]">
                      Selected Study
                    </div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-[#F4F1EA]">
                      {study.nctId}
                    </div>
                  </div>
                </div>
                <span className="rounded-full border border-[#314E6C] bg-[#20374F] px-3 py-1 text-xs font-medium text-[#D5E2EE]">
                  {study.phases.join(", ")}
                </span>
              </div>

              <h2 className="mt-4 font-serif text-xl font-semibold leading-snug text-[#F4F1EA] line-clamp-2">
                {study.briefTitle}
              </h2>

              <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3">
                  <dt className="text-[#839AB2]">Status</dt>
                  <dd className="mt-1 font-semibold text-[#F4F1EA]">{study.overallStatus}</dd>
                </div>
                <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3">
                  <dt className="text-[#839AB2]">Enrollment</dt>
                  <dd className="mt-1 font-semibold text-[#F4F1EA]">
                    {study.enrollmentCount !== null
                      ? `${study.enrollmentCount.toLocaleString()} (${study.enrollmentType})`
                      : "Not Reported"}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3">
                  <dt className="text-[#839AB2]">Lead Sponsor</dt>
                  <dd className="mt-1 truncate font-semibold text-[#F4F1EA]">
                    {study.leadSponsor}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3">
                  <dt className="text-[#839AB2]">Locations</dt>
                  <dd className="mt-1 font-semibold text-[#F4F1EA]">
                    {study.countryCount} Countries, {study.siteCount} Sites
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-[#2D4966] bg-[#0D1926] px-3.5 py-2.5 text-xs">
                <span className="font-medium text-[#839AB2]">
                  {mode === "live" ? "Primus zkTLS Active" : "Preview Mode"}
                </span>
                <button
                  type="button"
                  onClick={handleSealProtocol}
                  disabled={sealingProtocol}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#7BB8EC] hover:text-[#98C8F2] disabled:opacity-50"
                >
                  {sealingProtocol ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Sealing...</span>
                    </>
                  ) : (
                    <>
                      <span>Seal Record</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Sample NIH Trials Strip */}
        <div className="relative mt-9 border-t border-[#29435E] pt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
              Sample NIH Clinical Trials
            </span>
            <span className="text-xs text-[#839AB2]">
              Select any study to load live data from clinicaltrials.gov
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {LANDMARK_TRIALS.map((item) => {
              const selected = study.nctId === item.nctId;
              return (
                <button
                  key={item.nctId}
                  type="button"
                  onClick={() => {
                    setActiveTab("protocol");
                    loadStudyByNct(item.nctId);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    selected
                      ? "border-[#3B82C4] bg-[#20374F]"
                      : "border-[#29435E] bg-[#1B3046] hover:border-[#3D6084] hover:bg-[#20374F]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#314E6C] bg-[#132436]">
                      <img
                        src={item.icon}
                        alt={item.area}
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 object-contain"
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#F4F1EA]">
                        {item.shortName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#839AB2]">
                        {item.area} &middot; {item.phaseHint}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#314E6C] bg-[#0D1926] px-2 py-1 font-mono text-[11px] font-medium text-[#D5E2EE]">
                    {item.nctId}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3 Module Interactive Workbench */}
      <section id="workbench" className="mt-10 scroll-mt-24">
        {/* Module Selector Bar */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab("protocol")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              activeTab === "protocol"
                ? "border-[#3B82C4] bg-[#20374F] text-[#F4F1EA] shadow-sm"
                : "border-[#29435E] bg-[#16283B] text-[#F4F1EA] hover:border-[#3D6084]"
            }`}
          >
            <span
              className={`mt-0.5 rounded-lg px-2 py-1 font-mono text-xs font-semibold ${
                activeTab === "protocol"
                  ? "bg-[#3B82C4] text-white"
                  : "bg-[#20374F] text-[#D5E2EE]"
              }`}
            >
              01
            </span>
            <div>
              <div className="font-serif text-lg font-semibold leading-tight text-[#F4F1EA]">
                Protocol Record
              </div>
              <div className="mt-1 text-xs text-[#B8C7D9]">
                Inspect study phase, design, outcomes, and seal a record
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("comparator")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              activeTab === "comparator"
                ? "border-[#3B82C4] bg-[#20374F] text-[#F4F1EA] shadow-sm"
                : "border-[#29435E] bg-[#16283B] text-[#F4F1EA] hover:border-[#3D6084]"
            }`}
          >
            <span
              className={`mt-0.5 rounded-lg px-2 py-1 font-mono text-xs font-semibold ${
                activeTab === "comparator"
                  ? "bg-[#3B82C4] text-white"
                  : "bg-[#20374F] text-[#D5E2EE]"
              }`}
            >
              02
            </span>
            <div>
              <div className="font-serif text-lg font-semibold leading-tight text-[#F4F1EA]">
                Compare Two Trials
              </div>
              <div className="mt-1 text-xs text-[#B8C7D9]">
                Compare two NIH studies side by side and check for live changes
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("citation")}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
              activeTab === "citation"
                ? "border-[#3B82C4] bg-[#20374F] text-[#F4F1EA] shadow-sm"
                : "border-[#29435E] bg-[#16283B] text-[#F4F1EA] hover:border-[#3D6084]"
            }`}
          >
            <span
              className={`mt-0.5 rounded-lg px-2 py-1 font-mono text-xs font-semibold ${
                activeTab === "citation"
                  ? "bg-[#3B82C4] text-white"
                  : "bg-[#20374F] text-[#D5E2EE]"
              }`}
            >
              03
            </span>
            <div>
              <div className="font-serif text-lg font-semibold leading-tight text-[#F4F1EA]">
                Citations &amp; Export
              </div>
              <div className="mt-1 text-xs text-[#B8C7D9]">
                Copy AMA citations, BibTeX, compliance notes, or print a certificate
              </div>
            </div>
          </button>
        </div>

        {/* MODULE 01: PROTOCOL RECORD */}
        {activeTab === "protocol" && (
          <div key="panel-protocol" className="tn-panel-enter mt-6 space-y-6">
            {/* Search & Action Bar */}
            <div className="tn-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadStudyByNct(nctInput);
                  }}
                  className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <div className="flex-1">
                    <label
                      htmlFor="nct-search"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#839AB2]"
                    >
                      ClinicalTrials.gov NCT Number
                    </label>
                    <div className="relative mt-1.5">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#839AB2]" />
                      <input
                        id="nct-search"
                        type="text"
                        value={nctInput}
                        onChange={(e) => setNctInput(e.target.value)}
                        placeholder="Enter NCT number such as NCT04368728"
                        className="w-full rounded-xl border border-[#2D4966] bg-[#0D1926] py-2.5 pl-10 pr-4 font-mono text-sm text-[#EDF2F7] placeholder:text-[#6B8299] outline-none transition-colors focus:border-[#3B82C4]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loadingStudy}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#335374] bg-[#243E59] px-5 py-2.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:bg-[#2C4B6B] disabled:opacity-50"
                  >
                    {loadingStudy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    <span>Load Study</span>
                  </button>
                </form>

                <button
                  type="button"
                  onClick={handleSealProtocol}
                  disabled={sealingProtocol || loadingStudy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82C4] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E95D6] disabled:opacity-50"
                >
                  {sealingProtocol ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>Seal Protocol Receipt</span>
                </button>
              </div>

              {studyError && (
                <div className="mt-4 rounded-xl border border-[#595285] bg-[#27243D] px-4 py-3 text-sm text-[#7BB8EC]">
                  {studyError}
                </div>
              )}

              {sealedProtocolReceipt && (
                <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-[#2E614E] bg-[#1C3B31] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#7AD1A6]" />
                      <span className="text-sm font-semibold text-[#7AD1A6]">
                        Record Sealed ({sealedProtocolReceipt.payload.mode === "live" ? "Live Primus zkTLS" : "Preview Mode"})
                      </span>
                      <span className="rounded-md border border-[#2E614E] bg-[#122921] px-2 py-0.5 font-mono text-xs font-medium text-[#F4F1EA]">
                        {sealedProtocolReceipt.payload.id}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[#C7E7D7] break-all">
                      SHA256: {sealedProtocolReceipt.digestSha256}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRunDriftCheck(sealedProtocolReceipt.payload.primaryStudy)}
                      disabled={checkingDrift}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#335374] bg-[#243E59] px-3.5 py-2 text-xs font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B]"
                    >
                      {checkingDrift ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Activity className="h-3.5 w-3.5" />
                      )}
                      <span>Check Live Changes</span>
                    </button>
                    <Link
                      href={`/r/${sealedProtocolReceipt.payload.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E95D6]"
                    >
                      <span>Open Verifiable Dossier</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}

              {driftReport && activeTab === "protocol" && (
                <div className="mt-4 rounded-2xl border border-[#29435E] bg-[#1B3046] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[#F4F1EA]">
                      Live NIH Check for {driftReport.nctId}:{" "}
                      <span className={driftReport.hasDrift ? "text-[#7BB8EC]" : "text-[#7AD1A6]"}>
                        {driftReport.hasDrift
                          ? `${driftReport.changeCount} Fields Changed`
                          : "No Changes Since Sealing"}
                      </span>
                    </div>
                    <span className="text-xs text-[#839AB2]">
                      Checked {formatIsoTimestamp(driftReport.checkedAt)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {driftReport.fields.map((f) => (
                      <div
                        key={f.field}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          f.changed
                            ? "border-[#595285] bg-[#27243D]"
                            : "border-[#29435E] bg-[#132436]"
                        }`}
                      >
                        <div className="font-semibold text-[#F4F1EA]">{f.field}</div>
                        <div className="mt-1 text-[#839AB2] line-clamp-1">
                          Sealed: {f.sealedValue}
                        </div>
                        <div className="text-[#D5E2EE] line-clamp-1">
                          Live NIH: {f.liveValue}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Study Header + Phase Progression Track */}
            <div className="tn-card rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#314E6C] bg-[#20374F] px-2.5 py-1 font-mono text-xs font-semibold text-[#F4F1EA]">
                      <img
                        src={studyDomainIcon ?? "/icons/nih-mark.svg"}
                        alt="Study icon"
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5 object-contain"
                      />
                      <span>{study.nctId}</span>
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${statusPillClasses(
                        study.overallStatus
                      )}`}
                    >
                      {study.overallStatus}
                    </span>
                    {study.acronym !== "None Listed" && (
                      <span className="rounded-lg border border-[#314E6C] bg-[#1B3046] px-2.5 py-1 text-xs font-medium text-[#D5E2EE]">
                        {study.acronym}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-3 font-serif text-2xl font-semibold leading-snug text-[#F4F1EA] sm:text-3xl">
                    {study.briefTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#B8C7D9]">
                    {study.briefSummary}
                  </p>
                </div>
                <a
                  href={study.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#335374] bg-[#243E59] px-3.5 py-2 text-xs font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B]"
                >
                  <img
                    src="/icons/nih-mark.svg"
                    alt="NIH"
                    width={14}
                    height={14}
                    className="h-3.5 w-3.5 rounded-xs"
                  />
                  <span>View NIH Source JSON</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#B8C7D9]" />
                </a>
              </div>

              {/* Phase Progression Track */}
              <div className="mt-7 rounded-2xl border border-[#29435E] bg-[#1B3046] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    Study Phase
                  </span>
                  <span className="text-xs font-semibold text-[#F4F1EA]">
                    Reported: {study.phases.join(", ")}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-5 gap-2">
                  {PHASE_STEPS.map((p) => {
                    const reached = p.step <= study.highestPhaseStep;
                    const current = p.step === study.highestPhaseStep;
                    return (
                      <div key={p.label} className="flex flex-col gap-2">
                        <div
                          className={`h-2.5 w-full rounded-full transition-all duration-700 ease-out ${
                            current
                              ? "bg-[#3B82C4]"
                              : reached
                              ? "bg-[#5D86B0]"
                              : "bg-[#263F59]"
                          }`}
                        />
                        <span
                          className={`text-[11px] font-medium sm:text-xs ${
                            current
                              ? "font-semibold text-[#7BB8EC]"
                              : reached
                              ? "text-[#D5E2EE]"
                              : "text-[#6B8299]"
                          }`}
                        >
                          {p.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Enrollment & Study Design */}
              <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-5 lg:col-span-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    <Users className="h-4 w-4 text-[#B8C7D9]" />
                    <span>Enrollment &amp; Dates</span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="font-serif text-4xl font-semibold text-[#F4F1EA]">
                      {study.enrollmentCount !== null
                        ? study.enrollmentCount.toLocaleString()
                        : "N/A"}
                    </span>
                    <span className="rounded-full border border-[#314E6C] bg-[#20374F] px-2.5 py-0.5 text-xs font-medium text-[#D5E2EE]">
                      {study.enrollmentType} Participants
                    </span>
                  </div>
                  <dl className="mt-5 space-y-3 border-t border-[#29435E] pt-4 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#839AB2]">Start Date</dt>
                      <dd className="font-semibold text-[#F4F1EA]">{study.startDate}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#839AB2]">Primary Completion</dt>
                      <dd className="font-semibold text-[#F4F1EA]">
                        {study.primaryCompletionDate}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#839AB2]">Study Completion</dt>
                      <dd className="font-semibold text-[#F4F1EA]">{study.completionDate}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#839AB2]">Last NIH Update</dt>
                      <dd className="font-semibold text-[#F4F1EA]">
                        {study.lastUpdatePostDate}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-5 lg:col-span-7">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    <Layers className="h-4 w-4 text-[#B8C7D9]" />
                    <span>Study Design</span>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5">
                      <div className="text-xs text-[#839AB2]">Study Type</div>
                      <div className="mt-1 text-sm font-semibold text-[#F4F1EA]">
                        {study.studyType}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5">
                      <div className="text-xs text-[#839AB2]">Allocation</div>
                      <div className="mt-1 text-sm font-semibold text-[#F4F1EA]">
                        {study.allocation}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5">
                      <div className="text-xs text-[#839AB2]">Intervention Model</div>
                      <div className="mt-1 text-sm font-semibold text-[#F4F1EA]">
                        {study.interventionModel}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5">
                      <div className="text-xs text-[#839AB2]">Masking</div>
                      <div className="mt-1 text-sm font-semibold text-[#F4F1EA]">
                        {study.masking}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5 sm:col-span-2">
                      <div className="text-xs text-[#839AB2]">Primary Purpose &amp; Conditions</div>
                      <div className="mt-1 text-sm font-semibold text-[#F4F1EA]">
                        {study.primaryPurpose}
                        {study.conditions.length > 0
                          ? ` | ${study.conditions.slice(0, 3).join(", ")}`
                          : ""}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary Outcomes & Sponsor/Locations */}
              <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-5 lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                      <FileCheck2 className="h-4 w-4 text-[#B8C7D9]" />
                      <span>Primary Outcome Measures</span>
                    </div>
                    <span className="rounded-full border border-[#314E6C] bg-[#20374F] px-2.5 py-0.5 text-xs font-medium text-[#D5E2EE]">
                      {study.primaryOutcomes.length} Endpoints
                    </span>
                  </div>
                  <div className="mt-4 space-y-3">
                    {study.primaryOutcomes.length === 0 ? (
                      <div className="rounded-xl border border-[#29435E] bg-[#132436] p-4 text-sm text-[#839AB2]">
                        No primary outcome measures listed in this registry record.
                      </div>
                    ) : (
                      study.primaryOutcomes.map((outcome, idx) => (
                        <div
                          key={`${idx}-${outcome.measure.slice(0, 24)}`}
                          className="rounded-xl border border-[#29435E] bg-[#132436] p-3.5"
                        >
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                            <div className="text-sm font-semibold leading-snug text-[#F4F1EA]">
                              {idx + 1}. {outcome.measure}
                            </div>
                            <span className="self-start shrink-0 rounded-md border border-[#314E6C] bg-[#20374F] px-2 py-0.5 text-[11px] font-medium text-[#D5E2EE]">
                              {outcome.timeFrame}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#839AB2] line-clamp-2">
                            {outcome.description}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-5 lg:col-span-5">
                  <div className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                      <Building2 className="h-4 w-4 text-[#B8C7D9]" />
                      <span>Sponsor &amp; Collaborators</span>
                    </div>
                    <div className="mt-3 text-base font-semibold text-[#F4F1EA]">
                      {study.leadSponsor}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#839AB2]">
                      Category: {study.sponsorClass}
                    </div>
                    {study.collaborators.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {study.collaborators.map((c) => (
                          <span
                            key={c}
                            className="rounded-lg border border-[#314E6C] bg-[#20374F] px-2.5 py-1 text-xs font-medium text-[#D5E2EE]"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#29435E] bg-[#1B3046] p-5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                      <Globe2 className="h-4 w-4 text-[#B8C7D9]" />
                      <span>Trial Locations</span>
                    </div>
                    <div className="mt-3 flex items-center gap-6">
                      <div>
                        <div className="font-serif text-3xl font-semibold text-[#F4F1EA]">
                          {study.countryCount}
                        </div>
                        <div className="text-xs text-[#839AB2]">Countries</div>
                      </div>
                      <div className="h-9 w-px bg-[#29435E]" />
                      <div>
                        <div className="font-serif text-3xl font-semibold text-[#F4F1EA]">
                          {study.siteCount}
                        </div>
                        <div className="text-xs text-[#839AB2]">Clinical Sites</div>
                      </div>
                    </div>
                    {study.countries.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {study.countries.map((country) => (
                          <span
                            key={country}
                            className="rounded-lg border border-[#314E6C] bg-[#132436] px-2 py-0.5 text-[11px] font-medium text-[#B8C7D9]"
                          >
                            {country}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 02: COMPARE TWO TRIALS */}
        {activeTab === "comparator" && (
          <div key="panel-comparator" className="tn-panel-enter mt-6 space-y-6">
            <div className="tn-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#F4F1EA]">
                    Compare Two NIH Studies
                  </h2>
                  <p className="mt-1 text-sm text-[#B8C7D9]">
                    Review phase, enrollment, masking, duration, and primary endpoints side by side,
                    then seal a joint record.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSealComparison}
                  disabled={sealingComparison || loadingCompare}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3B82C4] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E95D6] disabled:opacity-50"
                >
                  {sealingComparison ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>Seal Comparison Receipt</span>
                </button>
              </div>

              {/* Quick Presets */}
              <div className="mt-4 flex flex-wrap gap-2">
                {COMPARISON_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => loadComparisonPair(preset.nctIdA, preset.nctIdB)}
                    className="rounded-full border border-[#314E6C] bg-[#20374F] px-3.5 py-1.5 text-xs font-medium text-[#D5E2EE] transition-colors hover:border-[#3B82C4] hover:text-[#F4F1EA]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Custom Inputs */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadComparisonPair(nctInputA, nctInputB);
                }}
                className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <label
                    htmlFor="compare-a"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#839AB2]"
                  >
                    Study A NCT Number
                  </label>
                  <input
                    id="compare-a"
                    type="text"
                    value={nctInputA}
                    onChange={(e) => setNctInputA(e.target.value)}
                    placeholder="NCT03548935"
                    className="mt-1.5 w-full rounded-xl border border-[#2D4966] bg-[#0D1926] px-3.5 py-2.5 font-mono text-sm text-[#EDF2F7] outline-none focus:border-[#3B82C4]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label
                    htmlFor="compare-b"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#839AB2]"
                  >
                    Study B NCT Number
                  </label>
                  <input
                    id="compare-b"
                    type="text"
                    value={nctInputB}
                    onChange={(e) => setNctInputB(e.target.value)}
                    placeholder="NCT04184622"
                    className="mt-1.5 w-full rounded-xl border border-[#2D4966] bg-[#0D1926] px-3.5 py-2.5 font-mono text-sm text-[#EDF2F7] outline-none focus:border-[#3B82C4]"
                  />
                </div>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={loadingCompare}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#335374] bg-[#243E59] px-4 py-2.5 text-sm font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B] disabled:opacity-50"
                  >
                    {loadingCompare ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Scale className="h-4 w-4" />
                    )}
                    <span>Compare</span>
                  </button>
                </div>
              </form>

              {compareError && (
                <div className="mt-4 rounded-xl border border-[#595285] bg-[#27243D] px-4 py-3 text-sm text-[#7BB8EC]">
                  {compareError}
                </div>
              )}

              {sealedComparisonReceipt && (
                <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#2E614E] bg-[#1C3B31] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#7AD1A6]">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Comparison Record Sealed</span>
                      <span className="rounded-md border border-[#2E614E] bg-[#122921] px-2 py-0.5 font-mono text-xs text-[#F4F1EA]">
                        {sealedComparisonReceipt.payload.id}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-[#C7E7D7] break-all">
                      SHA256: {sealedComparisonReceipt.digestSha256}
                    </div>
                  </div>
                  <Link
                    href={`/r/${sealedComparisonReceipt.payload.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E95D6]"
                  >
                    <span>Verify Comparison Dossier</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* Comparison Summary Strip */}
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
                  <div className="text-xs text-[#839AB2]">Enrollment Ratio (A to B)</div>
                  <div className="mt-1 font-serif text-2xl font-semibold text-[#F4F1EA]">
                    {comparisonSummary.enrollmentRatio}
                  </div>
                </div>
                <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
                  <div className="text-xs text-[#839AB2]">Phase Match</div>
                  <div className="mt-1 font-serif text-2xl font-semibold text-[#F4F1EA]">
                    {comparisonSummary.samePhase ? "Same Phase" : "Different Phases"}
                  </div>
                </div>
                <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-4">
                  <div className="text-xs text-[#839AB2]">Primary Duration</div>
                  <div className="mt-1 font-serif text-2xl font-semibold text-[#F4F1EA]">
                    {comparisonSummary.studyADurationMonths !== null
                      ? `${comparisonSummary.studyADurationMonths} mo`
                      : "N/A"}{" "}
                    vs{" "}
                    {comparisonSummary.studyBDurationMonths !== null
                      ? `${comparisonSummary.studyBDurationMonths} mo`
                      : "N/A"}
                  </div>
                </div>
              </div>

              {/* Side by Side Table */}
              <div className="mt-6 overflow-x-auto rounded-2xl border border-[#29435E]">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#29435E] bg-[#132436]">
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                        Field
                      </th>
                      <th className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[#7BB8EC]">
                          {compareA.nctId}
                        </div>
                        <div className="mt-0.5 font-serif text-base font-semibold text-[#F4F1EA] line-clamp-1">
                          {compareA.briefTitle}
                        </div>
                      </th>
                      <th className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[#7BB8EC]">
                          {compareB.nctId}
                        </div>
                        <div className="mt-0.5 font-serif text-base font-semibold text-[#F4F1EA] line-clamp-1">
                          {compareB.briefTitle}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#29435E] bg-[#1B3046]">
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Phase</td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareA.phases.join(", ")}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareB.phases.join(", ")}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Status</td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareA.overallStatus}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareB.overallStatus}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Enrollment</td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareA.enrollmentCount !== null
                          ? `${compareA.enrollmentCount.toLocaleString()} (${compareA.enrollmentType})`
                          : "Not Reported"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#F4F1EA]">
                        {compareB.enrollmentCount !== null
                          ? `${compareB.enrollmentCount.toLocaleString()} (${compareB.enrollmentType})`
                          : "Not Reported"}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Masking &amp; Design</td>
                      <td className="px-4 py-3 text-[#B8C7D9]">
                        {compareA.masking}, {compareA.allocation}
                      </td>
                      <td className="px-4 py-3 text-[#B8C7D9]">
                        {compareB.masking}, {compareB.allocation}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Lead Sponsor</td>
                      <td className="px-4 py-3 text-[#F4F1EA]">{compareA.leadSponsor}</td>
                      <td className="px-4 py-3 text-[#F4F1EA]">{compareB.leadSponsor}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Primary Endpoint</td>
                      <td className="px-4 py-3 text-xs leading-relaxed text-[#B8C7D9]">
                        {compareA.primaryOutcomes[0]?.measure ?? "Not Reported"}
                      </td>
                      <td className="px-4 py-3 text-xs leading-relaxed text-[#B8C7D9]">
                        {compareB.primaryOutcomes[0]?.measure ?? "Not Reported"}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium text-[#839AB2]">Locations</td>
                      <td className="px-4 py-3 text-[#F4F1EA]">
                        {compareA.countryCount} Countries, {compareA.siteCount} Sites
                      </td>
                      <td className="px-4 py-3 text-[#F4F1EA]">
                        {compareB.countryCount} Countries, {compareB.siteCount} Sites
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Drift Check Panel */}
            <div className="tn-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-[#F4F1EA]">
                    Check for Live NIH Changes
                  </h3>
                  <p className="mt-1 text-sm text-[#B8C7D9]">
                    Fetch the current ClinicalTrials.gov record for {study.nctId} and compare
                    enrollment, status, phase, and endpoints against your saved snapshot.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleRunDriftCheck(sealedProtocolReceipt?.payload.primaryStudy ?? study)
                  }
                  disabled={checkingDrift}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#335374] bg-[#243E59] px-4 py-2.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:bg-[#2C4B6B] disabled:opacity-50"
                >
                  {checkingDrift ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Activity className="h-4 w-4 text-[#7BB8EC]" />
                  )}
                  <span>Run Live Drift Check</span>
                </button>
              </div>

              {driftError && (
                <div className="mt-4 rounded-xl border border-[#595285] bg-[#27243D] px-4 py-3 text-sm text-[#7BB8EC]">
                  {driftError}
                </div>
              )}

              {driftReport && (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {driftReport.fields.map((f) => (
                    <div
                      key={f.field}
                      className={`rounded-xl border p-3.5 text-xs ${
                        f.changed
                          ? "border-[#595285] bg-[#27243D]"
                          : "border-[#29435E] bg-[#1B3046]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#F4F1EA]">{f.field}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            f.changed
                              ? "border border-[#595285] bg-[#1E1C30] text-[#7BB8EC]"
                              : "border border-[#2E614E] bg-[#1C3B31] text-[#7AD1A6]"
                          }`}
                        >
                          {f.changed ? "Changed" : "Matched"}
                        </span>
                      </div>
                      <div className="mt-2 text-[#839AB2]">Snapshot: {f.sealedValue}</div>
                      <div className="mt-0.5 font-medium text-[#D5E2EE]">
                        Live NIH: {f.liveValue}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODULE 03: CITATIONS & EXPORT */}
        {activeTab === "citation" && (
          <div key="panel-citation" className="tn-panel-enter mt-6 tn-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#F4F1EA]">
                  Citations &amp; Compliance Export
                </h2>
                <p className="mt-1 text-sm text-[#B8C7D9]">
                  Ready to use references and summary documents for{" "}
                  <span className="font-mono font-semibold text-[#F4F1EA]">{study.nctId}</span>.
                </p>
              </div>
              {!sealedProtocolReceipt && (
                <button
                  type="button"
                  onClick={handleSealProtocol}
                  disabled={sealingProtocol}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3B82C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E95D6]"
                >
                  {sealingProtocol ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>Seal Record First</span>
                </button>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-b border-[#29435E] pb-4">
              {(
                [
                  ["ama", "AMA Citation"],
                  ["bibtex", "BibTeX Entry"],
                  ["memo", "Compliance Memo"],
                  ["certificate", "Printable Certificate"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCitationTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    citationTab === key
                      ? "bg-[#3B82C4] text-white"
                      : "border border-[#314E6C] bg-[#20374F] text-[#D5E2EE] hover:text-[#F4F1EA]"
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {citationTab === "ama" && (
              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    AMA Medical Journal Format
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("ama", amaCitation)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#335374] bg-[#243E59] px-3 py-1.5 text-xs font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B]"
                  >
                    {copiedKey === "ama" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#7AD1A6]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        <span>Copy Citation</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-3 rounded-xl border border-[#2D4966] bg-[#0D1926] p-4 font-serif text-base leading-relaxed text-[#EDF2F7]">
                  {amaCitation}
                </div>
              </div>
            )}

            {citationTab === "bibtex" && (
              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    LaTeX BibTeX Reference
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("bibtex", bibtexCitation)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#335374] bg-[#243E59] px-3 py-1.5 text-xs font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B]"
                  >
                    {copiedKey === "bibtex" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#7AD1A6]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        <span>Copy BibTeX</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-[#2D4966] bg-[#0D1926] p-4 font-mono text-xs leading-relaxed text-[#EDF2F7]">
                  {bibtexCitation}
                </pre>
              </div>
            )}

            {citationTab === "memo" && (
              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    Compliance Summary Note
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("memo", regulatoryMemo)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#335374] bg-[#243E59] px-3 py-1.5 text-xs font-semibold text-[#F4F1EA] hover:bg-[#2C4B6B]"
                  >
                    {copiedKey === "memo" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#7AD1A6]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        <span>Copy Memo</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-[#2D4966] bg-[#0D1926] p-4 font-mono text-xs leading-relaxed text-[#EDF2F7] whitespace-pre-wrap">
                  {regulatoryMemo}
                </pre>
              </div>
            )}

            {citationTab === "certificate" && (
              <div className="mt-5">
                <div className="no-print mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
                    Printable Verification Certificate
                  </span>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82C4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4E95D6]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Certificate</span>
                  </button>
                </div>

                <div className="rounded-2xl border-2 border-[#3B82C4] bg-[#132436] p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#29435E] pb-5">
                    <div className="flex items-center gap-3">
                      <img
                        src="/trialnotch-logo.svg"
                        alt="Trialnotch logo"
                        width={40}
                        height={40}
                        className="h-10 w-10"
                      />
                      <div>
                        <div className="font-serif text-xl font-semibold text-[#F4F1EA]">
                          Trialnotch Protocol Certificate
                        </div>
                        <div className="text-xs text-[#839AB2]">
                          Official NIH ClinicalTrials.gov Study Record
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center rounded-lg border border-[#D8D3C8] bg-[#F5F3EE] px-2.5 py-1.5">
                      <img
                        src="/brand/primus-logo.svg"
                        alt="Primus Labs"
                        width={88}
                        height={22}
                        className="h-4.5 w-auto object-contain"
                      />
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="font-mono text-xs font-medium text-[#7BB8EC]">
                      {study.nctId} &middot; {study.phases.join(", ")} &middot; {study.overallStatus}
                    </div>
                    <h3 className="mt-1.5 font-serif text-2xl font-semibold text-[#F4F1EA]">
                      {study.briefTitle}
                    </h3>
                  </div>

                  <dl className="mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-3">
                      <dt className="text-[#839AB2]">Lead Sponsor</dt>
                      <dd className="mt-1 font-semibold text-[#F4F1EA]">{study.leadSponsor}</dd>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-3">
                      <dt className="text-[#839AB2]">Enrollment</dt>
                      <dd className="mt-1 font-semibold text-[#F4F1EA]">
                        {study.enrollmentCount !== null
                          ? `${study.enrollmentCount.toLocaleString()} (${study.enrollmentType})`
                          : "Not Reported"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-[#29435E] bg-[#1B3046] p-3">
                      <dt className="text-[#839AB2]">Record Reference</dt>
                      <dd className="mt-1 font-mono font-semibold text-[#F4F1EA]">
                        {activeReceiptId}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 rounded-xl border border-[#2D4966] bg-[#0D1926] p-3.5 font-mono text-[11px] text-[#B8C7D9] break-all">
                    <div>SHA256 Digest: {activeDigest}</div>
                    <div className="mt-1">Verification Link: {verificationUrl}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Recent Sealed Records Section */}
      <section id="ledger" className="mt-14 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#F4F1EA]">
              Recent Sealed Records
            </h2>
            <p className="mt-1 text-sm text-[#839AB2]">
              Open any record below to inspect its SHA256 digest and verify authenticity.
            </p>
          </div>
          <span className="text-xs font-medium text-[#839AB2]">
            {ledger.length} Saved Records
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {ledger.length === 0 ? (
            <div className="tn-card rounded-2xl p-6 text-sm text-[#B8C7D9] md:col-span-2">
              No records have been sealed yet. Select{" "}
              <strong className="text-[#F4F1EA]">Seal Protocol Receipt</strong> above to save your
              first verifiable clinical trial record.
            </div>
          ) : (
            ledger.map((entry) => (
              <Link
                key={entry.id}
                href={`/r/${entry.id}`}
                className="tn-card tn-card-hover group flex items-center justify-between gap-4 rounded-2xl p-4 hover:border-[#3B82C4]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[#314E6C] bg-[#0D1926] px-2 py-0.5 font-mono text-xs font-medium text-[#F4F1EA]">
                      {entry.id}
                    </span>
                    <span className="rounded-md border border-[#314E6C] bg-[#20374F] px-2 py-0.5 text-[11px] font-medium text-[#D5E2EE]">
                      {entry.kind === "comparison" ? "Comparison" : "Protocol Record"}
                    </span>
                    <span className="text-[11px] text-[#839AB2]">
                      {entry.mode === "live" ? "Live Primus" : "Preview Mode"}
                    </span>
                  </div>
                  <div className="mt-2 truncate font-serif text-base font-semibold text-[#F4F1EA]">
                    {entry.title}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#839AB2]">
                    {entry.nctId} &middot; {entry.leadSponsor} &middot;{" "}
                    {formatIsoTimestamp(entry.issuedAt)}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#839AB2] transition-transform group-hover:translate-x-1 group-hover:text-[#7BB8EC]" />
              </Link>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
