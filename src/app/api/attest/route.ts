import { NextRequest, NextResponse } from "next/server";
import { sealComparisonReceipt, sealProtocolReceipt } from "@/lib/provenance";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      kind?: "protocol" | "comparison";
      nctId?: string;
      nctIdA?: string;
      nctIdB?: string;
    };

    if (body.kind === "comparison") {
      if (!body.nctIdA || !body.nctIdB) {
        return NextResponse.json(
          { ok: false, error: "Both nctIdA and nctIdB are required for a comparison receipt." },
          { status: 400 }
        );
      }
      const receipt = await sealComparisonReceipt(body.nctIdA, body.nctIdB);
      return NextResponse.json({ ok: true, receipt });
    }

    const nctId = body.nctId ?? body.nctIdA ?? "";
    if (!nctId) {
      return NextResponse.json(
        { ok: false, error: "An NCT identifier is required to seal a protocol receipt." },
        { status: 400 }
      );
    }
    const receipt = await sealProtocolReceipt(nctId);
    return NextResponse.json({ ok: true, receipt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to seal protocol receipt.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
