import { NextResponse } from "next/server";
import { primusCredentials } from "@/lib/secrets";

export const dynamic = "force-dynamic";

export async function GET() {
  const creds = primusCredentials();
  return NextResponse.json({
    ok: true,
    service: "trialnotch",
    mode: creds.live ? "live" : "preview",
    primusLive: creds.live,
    primusConfigured: creds.live,
    timestamp: new Date().toISOString(),
  });
}
