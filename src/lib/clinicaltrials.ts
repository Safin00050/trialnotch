import { cleanText, formatClinicalDate, formatEnumLabel, normalizeNctId } from "./sanitize";
import type { ClinicalStudySnapshot, ComparisonSummary, DriftFieldChange, DriftReport, PrimaryOutcomeItem } from "./types";

export const LANDMARK_TRIALS = [
  {
    nctId: "NCT04368728",
    shortName: "Pfizer BioNTech Vaccine",
    area: "Vaccines",
    phaseHint: "Phase 2 and 3",
    icon: "/icons/vaccine.svg",
  },
  {
    nctId: "NCT03548935",
    shortName: "Semaglutide STEP 1",
    area: "Metabolic",
    phaseHint: "Phase 3",
    icon: "/icons/metabolic.svg",
  },
  {
    nctId: "NCT03745287",
    shortName: "CRISPR Casgevy Sickle Cell",
    area: "Gene Therapy",
    phaseHint: "Phase 1 to 3",
    icon: "/icons/gene.svg",
  },
  {
    nctId: "NCT03887455",
    shortName: "Lecanemab Clarity AD",
    area: "Neurology",
    phaseHint: "Phase 3",
    icon: "/icons/neurology.svg",
  },
  {
    nctId: "NCT01295827",
    shortName: "Pembrolizumab KEYNOTE 001",
    area: "Oncology",
    phaseHint: "Phase 1",
    icon: "/icons/oncology.svg",
  },
  {
    nctId: "NCT02435849",
    shortName: "Tisagenlecleucel ELIANA",
    area: "Cell Therapy",
    phaseHint: "Phase 2",
    icon: "/icons/cell.svg",
  },
] as const;

export const COMPARISON_PRESETS = [
  {
    label: "Semaglutide STEP 1 vs Tirzepatide SURMOUNT 1",
    nctIdA: "NCT03548935",
    nctIdB: "NCT04184622",
    domain: "Metabolic Obesity",
  },
  {
    label: "Pfizer BioNTech vs Moderna mRNA 1273",
    nctIdA: "NCT04368728",
    nctIdB: "NCT04470427",
    domain: "Vaccine Efficacy",
  },
  {
    label: "Lecanemab Clarity AD vs Pembrolizumab KEYNOTE 001",
    nctIdA: "NCT03887455",
    nctIdB: "NCT01295827",
    domain: "Cross Specialty",
  },
] as const;

export function buildClinicalTrialsUrl(nctId: string): string {
  return `https://clinicaltrials.gov/api/v2/studies/${nctId}`;
}

// The full study record can exceed 2 MB because it includes results data, which stalls
// the Primus proxytls plain client. The attested request asks only for the protocol
// modules that the receipt is built from.
export const ATTESTED_STUDY_FIELDS = [
  "protocolSection.identificationModule",
  "protocolSection.statusModule",
  "protocolSection.designModule",
  "protocolSection.sponsorCollaboratorsModule",
  "protocolSection.outcomesModule",
].join(",");

export function buildAttestedClinicalTrialsUrl(nctId: string): string {
  return `${buildClinicalTrialsUrl(nctId)}?fields=${ATTESTED_STUDY_FIELDS}`;
}

function highestPhaseFromRaw(rawPhases: unknown): number {
  if (!Array.isArray(rawPhases) || rawPhases.length === 0) return 0;
  let maxStep = 0;
  for (const item of rawPhases) {
    const val = String(item ?? "").toUpperCase();
    if (val.includes("4")) maxStep = Math.max(maxStep, 4);
    else if (val.includes("3")) maxStep = Math.max(maxStep, 3);
    else if (val.includes("2")) maxStep = Math.max(maxStep, 2);
    else if (val.includes("1")) maxStep = Math.max(maxStep, 1);
  }
  return maxStep;
}

export function parseClinicalStudyJson(rawJson: unknown, requestedNctId: string): ClinicalStudySnapshot {
  const root = (rawJson ?? {}) as Record<string, unknown>;
  const ps = ((root.protocolSection ?? root) ?? {}) as Record<string, unknown>;
  const idMod = (ps.identificationModule ?? {}) as Record<string, unknown>;
  const statusMod = (ps.statusModule ?? {}) as Record<string, unknown>;
  const designMod = (ps.designModule ?? {}) as Record<string, unknown>;
  const designInfo = (designMod.designInfo ?? {}) as Record<string, unknown>;
  const maskingInfo = (designInfo.maskingInfo ?? {}) as Record<string, unknown>;
  const enrollmentInfo = (designMod.enrollmentInfo ?? {}) as Record<string, unknown>;
  const sponsorMod = (ps.sponsorCollaboratorsModule ?? {}) as Record<string, unknown>;
  const leadSponsorObj = (sponsorMod.leadSponsor ?? {}) as Record<string, unknown>;
  const conditionsMod = (ps.conditionsModule ?? {}) as Record<string, unknown>;
  const armsMod = (ps.armsInterventionsModule ?? {}) as Record<string, unknown>;
  const outcomesMod = (ps.outcomesModule ?? {}) as Record<string, unknown>;
  const contactsMod = (ps.contactsLocationsModule ?? {}) as Record<string, unknown>;
  const descMod = (ps.descriptionModule ?? {}) as Record<string, unknown>;

  const nctId = normalizeNctId(String(idMod.nctId ?? requestedNctId)) ?? requestedNctId;
  const rawPhases = Array.isArray(designMod.phases) ? designMod.phases : [];
  const phases =
    rawPhases.length > 0
      ? rawPhases.map((p) => formatEnumLabel(p, "Not Applicable"))
      : ["Not Applicable"];

  const collaborators = Array.isArray(sponsorMod.collaborators)
    ? sponsorMod.collaborators
        .map((c) => cleanText((c as Record<string, unknown>)?.name, ""))
        .filter(Boolean)
        .slice(0, 8)
    : [];

  const conditions = Array.isArray(conditionsMod.conditions)
    ? conditionsMod.conditions.map((c) => cleanText(c, "")).filter(Boolean).slice(0, 8)
    : [];

  const interventions = Array.isArray(armsMod.interventions)
    ? armsMod.interventions
        .map((item) => {
          const rec = (item ?? {}) as Record<string, unknown>;
          const type = formatEnumLabel(rec.type, "");
          const name = cleanText(rec.name, "");
          return name ? (type ? `${name} (${type})` : name) : "";
        })
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const primaryOutcomes: PrimaryOutcomeItem[] = Array.isArray(outcomesMod.primaryOutcomes)
    ? outcomesMod.primaryOutcomes.slice(0, 6).map((item) => {
        const rec = (item ?? {}) as Record<string, unknown>;
        return {
          measure: cleanText(rec.measure, "Primary Endpoint"),
          timeFrame: cleanText(rec.timeFrame, "Study Duration"),
          description: cleanText(rec.description, "Official primary clinical outcome measure."),
        };
      })
    : [];

  const locations = Array.isArray(contactsMod.locations) ? contactsMod.locations : [];
  const countrySet = new Set<string>();
  for (const loc of locations) {
    const country = cleanText((loc as Record<string, unknown>)?.country, "");
    if (country) countrySet.add(country);
  }
  const countries = Array.from(countrySet).sort();

  const rawStartDate = String(((statusMod.startDateStruct as Record<string, unknown>)?.date) ?? "");
  const rawPrimaryCompletionDate = String(
    ((statusMod.primaryCompletionDateStruct as Record<string, unknown>)?.date) ?? ""
  );
  const rawCompletionDate = String(
    ((statusMod.completionDateStruct as Record<string, unknown>)?.date) ?? ""
  );
  const rawLastUpdate = String(
    ((statusMod.lastUpdatePostDateStruct as Record<string, unknown>)?.date) ?? ""
  );

  const countNum = typeof enrollmentInfo.count === "number" ? enrollmentInfo.count : null;

  return {
    nctId,
    sourceUrl: buildClinicalTrialsUrl(nctId),
    briefTitle: cleanText(idMod.briefTitle, `Clinical Study ${nctId}`),
    officialTitle: cleanText(idMod.officialTitle, cleanText(idMod.briefTitle, `Clinical Study ${nctId}`)),
    acronym: cleanText(idMod.acronym, "None Listed"),
    overallStatus: formatEnumLabel(statusMod.overallStatus, "Unknown Status"),
    rawStatus: String(statusMod.overallStatus ?? "UNKNOWN"),
    phases,
    highestPhaseStep: highestPhaseFromRaw(rawPhases),
    studyType: formatEnumLabel(designMod.studyType, "Interventional"),
    allocation: formatEnumLabel(designInfo.allocation, "Not Applicable"),
    interventionModel: formatEnumLabel(designInfo.interventionModel, "Single Group"),
    masking: formatEnumLabel(maskingInfo.masking, "Open Label"),
    primaryPurpose: formatEnumLabel(designInfo.primaryPurpose, "Treatment"),
    enrollmentCount: countNum,
    enrollmentType: formatEnumLabel(enrollmentInfo.type, "Reported"),
    startDate: formatClinicalDate(rawStartDate),
    rawStartDate,
    primaryCompletionDate: formatClinicalDate(rawPrimaryCompletionDate),
    rawPrimaryCompletionDate,
    completionDate: formatClinicalDate(rawCompletionDate),
    lastUpdatePostDate: formatClinicalDate(rawLastUpdate),
    leadSponsor: cleanText(leadSponsorObj.name, "Independent Sponsor"),
    sponsorClass: formatEnumLabel(leadSponsorObj.class, "Other"),
    collaborators,
    conditions,
    interventions,
    primaryOutcomes,
    countryCount: countries.length,
    countries: countries.slice(0, 12),
    siteCount: locations.length,
    briefSummary: cleanText(descMod.briefSummary, "Official NIH ClinicalTrials.gov protocol record.").slice(0, 420),
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchClinicalStudy(rawNctId: string): Promise<{
  snapshot: ClinicalStudySnapshot;
  rawBody: string;
  httpStatus: number;
}> {
  const nctId = normalizeNctId(rawNctId);
  if (!nctId) {
    throw new Error("Please enter a valid NCT identifier such as NCT04368728.");
  }
  const url = buildClinicalTrialsUrl(nctId);
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`NIH ClinicalTrials.gov returned status ${res.status} for ${nctId}.`);
  }
  const rawBody = await res.text();
  const parsed = JSON.parse(rawBody) as unknown;
  const snapshot = parseClinicalStudyJson(parsed, nctId);
  return { snapshot, rawBody, httpStatus: res.status };
}

function durationMonths(start: string, end: string): number | null {
  if (!start || !end) return null;
  const s = new Date(start.length === 7 ? `${start}-01` : start);
  const e = new Date(end.length === 7 ? `${end}-01` : end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
  return months >= 0 ? months : null;
}

export function buildComparisonSummary(
  a: ClinicalStudySnapshot,
  b: ClinicalStudySnapshot
): ComparisonSummary {
  const countA = a.enrollmentCount;
  const countB = b.enrollmentCount;
  let enrollmentDelta: number | null = null;
  let enrollmentRatio = "Not Comparable";
  if (countA !== null && countB !== null) {
    enrollmentDelta = countA - countB;
    if (countB > 0) {
      enrollmentRatio = `${(countA / countB).toFixed(2)}x`;
    }
  }
  return {
    enrollmentDelta,
    enrollmentRatio,
    samePhase: a.phases.join(", ") === b.phases.join(", "),
    sameStatus: a.overallStatus === b.overallStatus,
    studyADurationMonths: durationMonths(a.rawStartDate, a.rawPrimaryCompletionDate),
    studyBDurationMonths: durationMonths(b.rawStartDate, b.rawPrimaryCompletionDate),
  };
}

export function computeDriftReport(
  sealed: ClinicalStudySnapshot,
  live: ClinicalStudySnapshot
): DriftReport {
  const fields: DriftFieldChange[] = [
    {
      field: "Overall Status",
      sealedValue: sealed.overallStatus,
      liveValue: live.overallStatus,
      changed: sealed.overallStatus !== live.overallStatus,
    },
    {
      field: "Trial Phase",
      sealedValue: sealed.phases.join(", "),
      liveValue: live.phases.join(", "),
      changed: sealed.phases.join(", ") !== live.phases.join(", "),
    },
    {
      field: "Enrollment Count",
      sealedValue: sealed.enrollmentCount !== null ? `${sealed.enrollmentCount.toLocaleString()} (${sealed.enrollmentType})` : "Not Reported",
      liveValue: live.enrollmentCount !== null ? `${live.enrollmentCount.toLocaleString()} (${live.enrollmentType})` : "Not Reported",
      changed: sealed.enrollmentCount !== live.enrollmentCount || sealed.enrollmentType !== live.enrollmentType,
    },
    {
      field: "Primary Outcome Count",
      sealedValue: `${sealed.primaryOutcomes.length} Official Endpoints`,
      liveValue: `${live.primaryOutcomes.length} Official Endpoints`,
      changed: sealed.primaryOutcomes.length !== live.primaryOutcomes.length,
    },
    {
      field: "Primary Endpoint Title",
      sealedValue: sealed.primaryOutcomes[0]?.measure ?? "Not Reported",
      liveValue: live.primaryOutcomes[0]?.measure ?? "Not Reported",
      changed: (sealed.primaryOutcomes[0]?.measure ?? "") !== (live.primaryOutcomes[0]?.measure ?? ""),
    },
    {
      field: "Primary Completion Date",
      sealedValue: sealed.primaryCompletionDate,
      liveValue: live.primaryCompletionDate,
      changed: sealed.primaryCompletionDate !== live.primaryCompletionDate,
    },
  ];

  const changeCount = fields.filter((f) => f.changed).length;
  return {
    nctId: sealed.nctId,
    checkedAt: new Date().toISOString(),
    hasDrift: changeCount > 0,
    changeCount,
    fields,
  };
}
