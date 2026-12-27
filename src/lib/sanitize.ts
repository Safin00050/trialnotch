const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Removes dashes (-, –, —) and underscores (_) from user-facing display strings
 * and collapses whitespace so rendered UI copy stays completely natural.
 */
export function cleanText(value: unknown, fallback = "Not Reported"): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

export function formatEnumLabel(value: unknown, fallback = "Not Reported"): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const raw = value.trim().toUpperCase();
  const overrides: Record<string, string> = {
    EARLY_PHASE1: "Early Phase 1",
    PHASE1: "Phase 1",
    PHASE2: "Phase 2",
    PHASE3: "Phase 3",
    PHASE4: "Phase 4",
    NA: "Not Applicable",
    NOT_APPLICABLE: "Not Applicable",
    ACTIVE_NOT_RECRUITING: "Active Not Recruiting",
    NOT_YET_RECRUITING: "Not Yet Recruiting",
    ENROLLING_BY_INVITATION: "Enrolling By Invitation",
    COMPLETED: "Completed",
    RECRUITING: "Recruiting",
    TERMINATED: "Terminated",
    SUSPENDED: "Suspended",
    WITHDRAWN: "Withdrawn",
    UNKNOWN: "Unknown Status",
    INTERVENTIONAL: "Interventional",
    OBSERVATIONAL: "Observational",
    EXPANDED_ACCESS: "Expanded Access",
    RANDOMIZED: "Randomized",
    NON_RANDOMIZED: "Non Randomized",
    SINGLE_GROUP: "Single Group",
    PARALLEL: "Parallel Assignment",
    CROSSOVER: "Crossover Assignment",
    FACTORIAL: "Factorial Assignment",
    SEQUENTIAL: "Sequential Assignment",
    NONE: "Open Label",
    SINGLE: "Single Blind",
    DOUBLE: "Double Blind",
    TRIPLE: "Triple Blind",
    QUADRUPLE: "Quadruple Blind",
    ACTUAL: "Actual",
    ESTIMATED: "Estimated",
  };
  if (overrides[raw]) return overrides[raw];
  return cleanText(value, fallback)
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatClinicalDate(value: unknown, fallback = "Not Reported"): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const raw = value.trim();
  const full = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (full) {
    const year = Number(full[1]);
    const month = MONTHS[Number(full[2]) - 1] ?? full[2];
    const day = Number(full[3]);
    return `${month} ${day}, ${year}`;
  }
  const ym = /^(\d{4})-(\d{2})$/.exec(raw);
  if (ym) {
    const year = Number(ym[1]);
    const month = MONTHS[Number(ym[2]) - 1] ?? ym[2];
    return `${month} ${year}`;
  }
  return cleanText(raw, fallback);
}

export function formatIsoTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return cleanText(iso, "Unknown Time");
  const month = MONTHS[date.getUTCMonth()];
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${month} ${day}, ${year} at ${hh}:${mm} UTC`;
}

export function normalizeNctId(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^NCT\d{8}$/.test(cleaned)) return cleaned;
  return null;
}
