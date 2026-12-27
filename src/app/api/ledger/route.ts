import { NextRequest, NextResponse } from "next/server";
import { listLedger } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "10");
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 30) : 10;
  const entries = await listLedger(limit);
  return NextResponse.json({ ok: true, entries });
}
