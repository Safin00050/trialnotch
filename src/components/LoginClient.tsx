"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, LogOut, Wallet } from "lucide-react";

interface WalletOption {
  id: string;
  name: string;
  icon: string;
  detect: () => boolean;
  downloadUrl: string;
  hint: string;
}

interface StoredSession {
  provider: string;
  label: string;
  signedInAt: string;
}

declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      isRabby?: boolean;
      isCoinbaseWallet?: boolean;
      isTrust?: boolean;
      isBitKeep?: boolean;
      request?: (args: { method: string }) => Promise<string[]>;
    };
    bitkeep?: { ethereum?: { request?: (args: { method: string }) => Promise<string[]> } };
  }
}

const WALLETS: WalletOption[] = [
  {
    id: "metamask",
    name: "MetaMask",
    icon: "/wallets/metamask.svg",
    detect: () => Boolean(typeof window !== "undefined" && window.ethereum?.isMetaMask),
    downloadUrl: "https://metamask.io/download/",
    hint: "Browser extension & mobile app",
  },
  {
    id: "rabby",
    name: "Rabby Wallet",
    icon: "/wallets/rabby.svg",
    detect: () => Boolean(typeof window !== "undefined" && window.ethereum?.isRabby),
    downloadUrl: "https://rabby.io/",
    hint: "Desktop extension & mobile app",
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    icon: "/wallets/coinbase.png",
    detect: () => Boolean(typeof window !== "undefined" && window.ethereum?.isCoinbaseWallet),
    downloadUrl: "https://www.coinbase.com/wallet/downloads",
    hint: "Extension, iOS & Android",
  },
  {
    id: "bitget",
    name: "Bitget Wallet",
    icon: "/wallets/bitget.png",
    detect: () =>
      Boolean(
        typeof window !== "undefined" &&
          (window.bitkeep?.ethereum || window.ethereum?.isBitKeep)
      ),
    downloadUrl: "https://web3.bitget.com/en/wallet-download",
    hint: "Mobile & desktop wallet",
  },
  {
    id: "trust",
    name: "Trust Wallet",
    icon: "/wallets/trust.png",
    detect: () => Boolean(typeof window !== "undefined" && window.ethereum?.isTrust),
    downloadUrl: "https://trustwallet.com/download",
    hint: "Browser extension & phone app",
  },
];

const SOCIAL_CHANNELS = [
  {
    id: "discord",
    name: "Discord",
    icon: "/social/discord.svg",
    placeholder: "Enter Discord username or numeric ID",
  },
  {
    id: "gmail",
    name: "Gmail",
    icon: "/social/gmail.svg",
    placeholder: "Enter your Gmail address",
  },
  {
    id: "x",
    name: "X",
    icon: "/social/x.svg",
    placeholder: "Enter your @handle on X",
  },
] as const;

export function LoginClient() {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [missingWallet, setMissingWallet] = useState<WalletOption | null>(null);
  const [socialChannel, setSocialChannel] = useState<"discord" | "gmail" | "x">("discord");
  const [socialIdentifier, setSocialIdentifier] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("trialnotch_session");
      if (raw) {
        setSession(JSON.parse(raw) as StoredSession);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistSession = (next: StoredSession) => {
    setSession(next);
    try {
      window.localStorage.setItem("trialnotch_session", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleWalletConnect = async (wallet: WalletOption) => {
    setMissingWallet(null);
    setStatusMessage(null);
    const provider =
      wallet.id === "bitget" && window.bitkeep?.ethereum
        ? window.bitkeep.ethereum
        : window.ethereum;

    if (!provider?.request || !wallet.detect()) {
      setMissingWallet(wallet);
      setStatusMessage(
        `${wallet.name} is not installed on this browser or device. Use the official download link below.`
      );
      return;
    }

    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      const addr = accounts?.[0];
      if (!addr) {
        setStatusMessage("No wallet address was returned. Please approve the prompt in your wallet.");
        return;
      }
      const shortAddr = `${addr.slice(0, 6)}...${addr.slice(-4)}`;
      persistSession({
        provider: wallet.name,
        label: shortAddr,
        signedInAt: new Date().toISOString(),
      });
      setStatusMessage(`Connected with ${wallet.name} (${shortAddr}).`);
    } catch {
      setStatusMessage(`Connection request in ${wallet.name} was cancelled.`);
    }
  };

  const handleSocialLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = socialIdentifier.trim();
    if (!cleaned) {
      setStatusMessage("Please type your username, email, or handle to continue.");
      return;
    }
    const meta = SOCIAL_CHANNELS.find((c) => c.id === socialChannel)!;
    const formatted =
      socialChannel === "x" && !cleaned.startsWith("@") ? `@${cleaned}` : cleaned;
    persistSession({
      provider: meta.name,
      label: formatted,
      signedInAt: new Date().toISOString(),
    });
    setSocialIdentifier("");
    setStatusMessage(`Signed in with ${meta.name} as ${formatted}.`);
  };

  const handleSignOut = () => {
    setSession(null);
    setStatusMessage("Signed out of this browser session.");
    try {
      window.localStorage.removeItem("trialnotch_session");
    } catch {
      // ignore
    }
  };

  const currentSocial = SOCIAL_CHANNELS.find((c) => c.id === socialChannel)!;

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B4C6D8] hover:text-[#F3F1EC]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Trialnotch</span>
      </Link>

      <div className="mt-6 tn-card rounded-3xl p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#29435E] pb-6">
          <div>
            <h1 className="font-serif text-3xl font-semibold text-[#F3F1EC]">
              Sign In to Trialnotch
            </h1>
            <p className="mt-1.5 text-sm text-[#B4C6D8]">
              Connect a wallet or enter your Discord, Gmail, or X handle to link your sealed
              records.
            </p>
          </div>
          {session && (
            <div className="flex items-center gap-3 rounded-2xl border border-[#2E614E] bg-[#1C3B31] px-4 py-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#7AD1A6]" />
              <div className="text-xs">
                <div className="font-semibold text-[#F3F1EC]">{session.label}</div>
                <div className="text-[#C7E7D7]">{session.provider}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="ml-2 inline-flex items-center gap-1 rounded-lg border border-[#335374] bg-[#16283B] px-2.5 py-1 text-xs font-semibold text-[#F3F1EC] hover:bg-[#243E59]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {statusMessage && (
          <div className="mt-5 rounded-2xl border border-[#29435E] bg-[#1B3046] px-4 py-3 text-sm text-[#F3F1EC]">
            <div>{statusMessage}</div>
            {missingWallet && (
              <a
                href={missingWallet.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#7BB8EC] underline"
              >
                <span>Download {missingWallet.name} for Phone or PC</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
              <Wallet className="h-4 w-4 text-[#B4C6D8]" />
              <span>Web3 Wallets (Phone &amp; PC)</span>
            </div>
            <div className="mt-4 space-y-2.5">
              {WALLETS.map((wallet) => (
                <div
                  key={wallet.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#29435E] bg-[#1B3046] p-3.5 transition-colors hover:border-[#3D6084]"
                >
                  <button
                    type="button"
                    onClick={() => handleWalletConnect(wallet)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F8] p-1.5">
                      <img
                        src={wallet.icon}
                        alt={wallet.name}
                        width={24}
                        height={24}
                        className="h-6 w-6 object-contain"
                      />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#F3F1EC]">{wallet.name}</div>
                      <div className="text-xs text-[#839AB2]">{wallet.hint}</div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleWalletConnect(wallet)}
                      className="rounded-xl bg-[#3B82C4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4E95D6]"
                    >
                      Connect
                    </button>
                    <a
                      href={wallet.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Download ${wallet.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#314E6C] bg-[#132436] text-[#B4C6D8] hover:border-[#3B82C4] hover:text-[#F3F1EC]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#839AB2]">
              Handle Sign In
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#839AB2]">
              Choose Discord, Gmail, or X and enter your username, email, or handle.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {SOCIAL_CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSocialChannel(ch.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition-all ${
                    socialChannel === ch.id
                      ? "border-[#3B82C4] bg-[#20374F] text-[#F3F1EC]"
                      : "border-[#29435E] bg-[#1B3046] text-[#B4C6D8] hover:border-[#3D6084]"
                  }`}
                >
                  <img
                    src={ch.icon}
                    alt={ch.name}
                    width={20}
                    height={20}
                    className="h-5 w-5 object-contain"
                  />
                  <span>{ch.name}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleSocialLogin} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="social-handle"
                  className="block text-xs font-semibold text-[#839AB2]"
                >
                  {currentSocial.name} Identifier
                </label>
                <input
                  id="social-handle"
                  type="text"
                  value={socialIdentifier}
                  onChange={(e) => setSocialIdentifier(e.target.value)}
                  placeholder={currentSocial.placeholder}
                  className="mt-1.5 w-full rounded-xl border border-[#2D4966] bg-[#0D1926] px-3.5 py-2.5 text-sm text-[#EDF2F7] placeholder:text-[#6B8299] outline-none focus:border-[#3B82C4]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#3B82C4] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4E95D6]"
              >
                Continue with {currentSocial.name}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
