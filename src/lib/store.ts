import fs from "fs";
import os from "os";
import path from "path";
import { list, put } from "@vercel/blob";
import type { LedgerEntry, SignedTrialnotchReceipt } from "./types";

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "trialnotch-receipts.json");
const BLOB_PREFIX = "trialnotch/receipts/";

type StoreMap = Record<string, SignedTrialnotchReceipt>;
const memoryStore: StoreMap = {};

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function readLocalStore(): StoreMap {
  try {
    const raw = fs.readFileSync(LOCAL_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as StoreMap;
    return { ...parsed, ...memoryStore };
  } catch {
    return { ...memoryStore };
  }
}

function writeLocalStore(store: StoreMap): void {
  Object.assign(memoryStore, store);
  try {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store), "utf8");
  } catch {
    // memory store still active
  }
}

export async function saveReceipt(receipt: SignedTrialnotchReceipt): Promise<void> {
  const id = receipt.payload.id;
  const local = readLocalStore();
  local[id] = receipt;
  writeLocalStore(local);

  if (hasBlobToken()) {
    try {
      await put(`${BLOB_PREFIX}${id}.json`, JSON.stringify(receipt), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    } catch {
      // local fallback already written
    }
  }
}

export async function getReceipt(id: string): Promise<SignedTrialnotchReceipt | null> {
  const local = readLocalStore();
  if (local[id]) return local[id];

  if (hasBlobToken()) {
    try {
      const { blobs } = await list({ prefix: `${BLOB_PREFIX}${id}.json`, limit: 1 });
      const match = blobs.find((b) => b.pathname === `${BLOB_PREFIX}${id}.json`);
      if (match) {
        const res = await fetch(match.url, { cache: "no-store" });
        if (res.ok) {
          const receipt = (await res.json()) as SignedTrialnotchReceipt;
          local[id] = receipt;
          writeLocalStore(local);
          return receipt;
        }
      }
    } catch {
      // ignore blob errors
    }
  }
  return null;
}

function toLedgerEntry(receipt: SignedTrialnotchReceipt): LedgerEntry {
  const { payload, digestSha256 } = receipt;
  return {
    id: payload.id,
    kind: payload.kind,
    mode: payload.mode,
    issuedAt: payload.issuedAt,
    nctId: payload.primaryStudy.nctId,
    secondaryNctId: payload.secondaryStudy?.nctId,
    title:
      payload.kind === "comparison" && payload.secondaryStudy
        ? `${payload.primaryStudy.nctId} vs ${payload.secondaryStudy.nctId}`
        : payload.primaryStudy.briefTitle,
    leadSponsor: payload.primaryStudy.leadSponsor,
    overallStatus: payload.primaryStudy.overallStatus,
    phaseLabel: payload.primaryStudy.phases.join(", "),
    digestSha256,
  };
}

export async function listLedger(limit = 10): Promise<LedgerEntry[]> {
  const map: StoreMap = { ...readLocalStore() };

  if (hasBlobToken()) {
    try {
      const { blobs } = await list({ prefix: BLOB_PREFIX, limit: 20 });
      const sorted = blobs.sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      await Promise.all(
        sorted.slice(0, limit).map(async (blob) => {
          const id = blob.pathname.replace(BLOB_PREFIX, "").replace(/\.json$/, "");
          if (map[id]) return;
          try {
            const res = await fetch(blob.url, { cache: "no-store" });
            if (res.ok) {
              map[id] = (await res.json()) as SignedTrialnotchReceipt;
            }
          } catch {
            // ignore
          }
        })
      );
    } catch {
      // ignore
    }
  }

  return Object.values(map)
    .sort((a, b) => b.payload.issuedAt.localeCompare(a.payload.issuedAt))
    .slice(0, limit)
    .map(toLedgerEntry);
}
