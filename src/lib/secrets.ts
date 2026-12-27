import path from "path";
import os from "os";
import fs from "fs";

function normalizeHexSecret(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^0x[0-9a-fA-F]{1,64}$/.test(trimmed)) {
    return "0x" + trimmed.slice(2).padStart(64, "0");
  }
  return trimmed;
}

export function primusCredentials(): {
  live: boolean;
  appId: string | null;
  appSecret: string | null;
} {
  const appId = process.env.TRIALNOTCH_PRIMUS_APP_ID?.trim() || null;
  const appSecret = normalizeHexSecret(process.env.TRIALNOTCH_PRIMUS_APP_SECRET);
  return {
    live: Boolean(appId && appSecret),
    appId,
    appSecret,
  };
}

export function tokenSecret(): string {
  const fromEnv = process.env.TRIALNOTCH_SIGNING_SECRET?.trim();
  if (fromEnv) return fromEnv;
  try {
    const fromFile = fs.readFileSync(path.join(os.tmpdir(), "trialnotch-dev-signing.key"), "utf8").trim();
    if (fromFile) return fromFile;
  } catch {
    // preview fallback below
  }
  return "trialnotchPreviewSigningKey2026";
}
