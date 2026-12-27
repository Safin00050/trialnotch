import { NextRequest, NextResponse } from "next/server";
import { getReceipt } from "@/lib/store";
import { verifyTrialnotchReceipt } from "@/lib/provenance";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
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
