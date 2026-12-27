import { NextRequest, NextResponse } from "next/server";
import { verifyTrialnotchReceipt } from "@/lib/provenance";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { receipt?: unknown } | Record<string, unknown>;
    const candidate =
      body && typeof body === "object" && "receipt" in body && body.receipt
        ? body.receipt
        : body;
    const result = await verifyTrialnotchReceipt(candidate);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification request could not be parsed.";
    return NextResponse.json(
      {
        valid: false,
        reason: message,
        checks: {
          structureValid: false,
          digestMatch: false,
          hmacValid: false,
          primusChecked: false,
          primusVerified: false,
        },
      },
      { status: 400 }
    );
  }
}
