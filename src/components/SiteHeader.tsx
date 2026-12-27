"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserCheck } from "lucide-react";

interface SiteHeaderProps {
  mode: "live" | "preview";
}

interface StoredSession {
  provider: string;
  label: string;
}

export function SiteHeader({ mode }: SiteHeaderProps) {
  const [session, setSession] = useState<StoredSession | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("trialnotch_session");
      if (raw) {
        const parsed = JSON.parse(raw) as StoredSession;
        if (parsed?.label) setSession(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const isLive = mode === "live";

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#29435E] bg-[#131D2B]/82 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <img
            src="/trialnotch-logo.svg"
            alt="Trialnotch logo"
            width={34}
            height={34}
            className="h-8.5 w-8.5 shrink-0 transition-transform duration-200 group-hover:scale-105"
          />
          <div className="flex flex-col leading-none">
            <span className="font-serif text-xl font-semibold tracking-tight text-[#F3F1EC]">
              Trialnotch
            </span>
            <span className="mt-0.5 hidden text-[11px] font-medium text-[#839AB2] sm:block">
              Clinical Trial Records
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#B4C6D8] md:flex">
          <Link href="/#workbench" className="transition-colors hover:text-[#F3F1EC]">
            Protocol Record
          </Link>
          <Link href="/#workbench" className="transition-colors hover:text-[#F3F1EC]">
            Compare Trials
          </Link>
          <Link href="/#workbench" className="transition-colors hover:text-[#F3F1EC]">
            Citations
          </Link>
          <Link href="/#ledger" className="transition-colors hover:text-[#F3F1EC]">
            Recent Records
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div
            className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-[#D8D3C8] bg-[#F5F3EE] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#16283B]"
            title={isLive ? "Live Primus zkTLS Attestation Active" : "Preview Mode Active"}
          >
            <span
              className={`tn-pulse-dot h-2 w-2 rounded-full ${
                isLive ? "bg-[#166534]" : "bg-[#3B82C4]"
              }`}
            />
            <img
              src="/brand/primus-logo.svg"
              alt="Primus Labs"
              width={58}
              height={16}
              className="h-3.5 w-auto object-contain"
            />
            <span className="hidden sm:inline">
              {isLive ? "Live on Primus" : "Preview Mode"}
            </span>
            <span className="sm:hidden">
              {isLive ? "Live" : "Preview"}
            </span>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3B82C4] px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4E95D6]"
          >
            {session ? (
              <>
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">{session.label}</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
