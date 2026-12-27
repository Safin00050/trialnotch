import { NextRequest, NextResponse } from "next/server";
import { sealComparisonReceipt } from "@/lib/provenance";
import { verifyTrialnotchReceipt } from "@/lib/provenance";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { nctIdA?: string; nctIdB?: string };
    if (!body.nctIdA || !body.nctIdB) {
      return NextResponse.json(
        { ok: false, error: "Both nctIdA and nctIdB are required for a comparison receipt." },
        { status: 400 }
      );
    }
    const receipt = await sealComparisonReceipt(body.nctIdA, body.nctIdB);
    const verification = await verifyTrialnotchReceipt(receipt);
    return NextResponse.json({ ok: true, receipt, verification });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to seal comparison receipt.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
