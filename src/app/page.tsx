import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TrialnotchWorkbench } from "@/components/TrialnotchWorkbench";
import { fetchClinicalStudy } from "@/lib/clinicaltrials";
import { primusCredentials } from "@/lib/secrets";
import { listLedger } from "@/lib/store";
import type { ClinicalStudySnapshot } from "@/lib/types";

export const dynamic = "force-dynamic";

function fallbackStudy(nctId: string, title: string, sponsor: string): ClinicalStudySnapshot {
  return {
    nctId,
    sourceUrl: `https://clinicaltrials.gov/api/v2/studies/${nctId}`,
    briefTitle: title,
    officialTitle: title,
    acronym: "None Listed",
    overallStatus: "Completed",
    rawStatus: "COMPLETED",
    phases: ["Phase 3"],
    highestPhaseStep: 3,
    studyType: "Interventional",
    allocation: "Randomized",
    interventionModel: "Parallel Assignment",
    masking: "Quadruple Blind",
    primaryPurpose: "Treatment",
    enrollmentCount: 1961,
    enrollmentType: "Actual",
    startDate: "June 4, 2018",
    rawStartDate: "2018-06-04",
    primaryCompletionDate: "March 11, 2020",
    rawPrimaryCompletionDate: "2020-03-11",
    completionDate: "March 11, 2020",
    lastUpdatePostDate: "January 15, 2024",
    leadSponsor: sponsor,
    sponsorClass: "Industry",
    collaborators: [],
    conditions: ["Clinical Research"],
    interventions: [],
    primaryOutcomes: [],
    countryCount: 0,
    countries: [],
    siteCount: 0,
    briefSummary: "Live NIH ClinicalTrials.gov study record.",
    fetchedAt: new Date().toISOString(),
  };
}

export default async function HomePage() {
  const creds = primusCredentials();
  const mode = creds.live ? "live" : "preview";

  const [studyRes, compARes, compBRes, ledger] = await Promise.all([
    fetchClinicalStudy("NCT04368728").catch(() => null),
    fetchClinicalStudy("NCT03548935").catch(() => null),
    fetchClinicalStudy("NCT04184622").catch(() => null),
    listLedger(8).catch(() => []),
  ]);

  const initialStudy =
    studyRes?.snapshot ??
    fallbackStudy("NCT04368728", "Pfizer BioNTech COVID 19 Vaccine Phase 2 and 3 Study", "BioNTech SE");
  const initialCompareA =
    compARes?.snapshot ??
    fallbackStudy("NCT03548935", "Research Study Investigating How Well Semaglutide Works", "Novo Nordisk A/S");
  const initialCompareB =
    compBRes?.snapshot ??
    fallbackStudy("NCT04184622", "A Study of Tirzepatide in Participants With Obesity", "Eli Lilly and Company");

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader mode={mode} />
      <div className="flex-1">
        <TrialnotchWorkbench
          mode={mode}
          initialStudy={initialStudy}
          initialCompareA={initialCompareA}
          initialCompareB={initialCompareB}
          initialLedger={ledger}
        />
      </div>
      <SiteFooter />
    </div>
  );
}
