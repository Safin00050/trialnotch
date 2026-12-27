export type AttestationMode = "live" | "preview";
export type ReceiptKind = "protocol" | "comparison";

export interface PrimaryOutcomeItem {
  measure: string;
  timeFrame: string;
  description: string;
}

export interface ClinicalStudySnapshot {
  nctId: string;
  sourceUrl: string;
  briefTitle: string;
  officialTitle: string;
  acronym: string;
  overallStatus: string;
  rawStatus: string;
  phases: string[];
  highestPhaseStep: number; // 0 = Preclinical/NA, 1 = Phase 1, 2 = Phase 2, 3 = Phase 3, 4 = Phase 4
  studyType: string;
  allocation: string;
  interventionModel: string;
  masking: string;
  primaryPurpose: string;
  enrollmentCount: number | null;
  enrollmentType: string;
  startDate: string;
  rawStartDate: string;
  primaryCompletionDate: string;
  rawPrimaryCompletionDate: string;
  completionDate: string;
  lastUpdatePostDate: string;
  leadSponsor: string;
  sponsorClass: string;
  collaborators: string[];
  conditions: string[];
  interventions: string[];
  primaryOutcomes: PrimaryOutcomeItem[];
  countryCount: number;
  countries: string[];
  siteCount: number;
  briefSummary: string;
  fetchedAt: string;
}

export interface PrimusAttestationRecord {
  recipient: string;
  timestamp: number;
  data: string;
  signatures: string[];
  attestors: { attestorAddr: string; url: string }[];
  requestUrl: string;
  requestMethod: string;
  request: {
    url: string;
    header: string;
    method: string;
    body: string;
  };
  reponseResolve: { keyName: string; parseType: string; parsePath: string }[];
  attConditions: string;
  additionParams: string;
}

export interface SourceProofRecord {
  sourceLabel: string;
  url: string;
  fetchedAt: string;
  httpStatus: number;
  responseSha256: string;
  mode: AttestationMode;
  primusVerified: boolean;
  attestation?: PrimusAttestationRecord;
}

export interface ComparisonSummary {
  enrollmentDelta: number | null;
  enrollmentRatio: string;
  samePhase: boolean;
  sameStatus: boolean;
  studyADurationMonths: number | null;
  studyBDurationMonths: number | null;
}

export interface TrialnotchReceiptPayload {
  id: string;
  kind: ReceiptKind;
  mode: AttestationMode;
  issuedAt: string;
  primaryStudy: ClinicalStudySnapshot;
  secondaryStudy?: ClinicalStudySnapshot;
  comparison?: ComparisonSummary;
  proofs: SourceProofRecord[];
}

export interface SignedTrialnotchReceipt {
  payload: TrialnotchReceiptPayload;
  digestSha256: string;
  hmacSignature: string;
}

export interface LedgerEntry {
  id: string;
  kind: ReceiptKind;
  mode: AttestationMode;
  issuedAt: string;
  nctId: string;
  secondaryNctId?: string;
  title: string;
  leadSponsor: string;
  overallStatus: string;
  phaseLabel: string;
  digestSha256: string;
}

export interface VerificationResult {
  valid: boolean;
  reason: string;
  receipt?: SignedTrialnotchReceipt;
  checks: {
    structureValid: boolean;
    digestMatch: boolean;
    hmacValid: boolean;
    primusChecked: boolean;
    primusVerified: boolean;
  };
}

export interface DriftFieldChange {
  field: string;
  sealedValue: string;
  liveValue: string;
  changed: boolean;
}

export interface DriftReport {
  nctId: string;
  checkedAt: string;
  hasDrift: boolean;
  changeCount: number;
  fields: DriftFieldChange[];
}
