import { NextRequest, NextResponse } from "next/server";
import { getReceipt } from "@/lib/store";
import { verifyTrialnotchReceipt } from "@/lib/provenance";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = decodeURIComponent(rawId ?? "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Missing receipt id." }, { status: 400 });
  }
  const receipt = await getReceipt(id);
  if (!receipt) {
    return NextResponse.json({ ok: false, error: "Receipt not found in ledger." }, { status: 404 });
  }
  const verification = await verifyTrialnotchReceipt(receipt);
  return NextResponse.json({ ok: true, receipt, verification });
}
