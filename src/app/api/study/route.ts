import { NextRequest, NextResponse } from "next/server";
import { fetchClinicalStudy } from "@/lib/clinicaltrials";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const nct = request.nextUrl.searchParams.get("nct") ?? "";
  if (!nct.trim()) {
    return NextResponse.json(
      { error: "Missing required nct query parameter." },
      { status: 400 }
    );
  }
  try {
    const { snapshot } = await fetchClinicalStudy(nct);
    return NextResponse.json({ ok: true, study: snapshot });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load study from NIH ClinicalTrials.gov.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
