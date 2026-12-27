import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ReceiptVerifierClient } from "@/components/ReceiptVerifierClient";
import { verifyTrialnotchReceipt } from "@/lib/provenance";
import { primusCredentials } from "@/lib/secrets";
import { getReceipt } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const creds = primusCredentials();
  const mode = creds.live ? "live" : "preview";
  const receipt = await getReceipt(id);

  if (!receipt) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader mode={mode} />
        <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
          <div className="tn-card rounded-3xl p-8">
            <h1 className="font-serif text-3xl font-semibold text-[#F3F1EC]">
              Record Not Found
            </h1>
            <p className="mt-3 text-sm text-[#B4C6D8]">
              No clinical trial receipt matched identifier{" "}
              <span className="font-mono font-semibold text-[#7BB8EC]">{id}</span>.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center rounded-xl bg-[#3B82C4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E95D6]"
            >
              Return to Trialnotch
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const verification = await verifyTrialnotchReceipt(receipt);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader mode={mode} />
      <div className="flex-1">
        <ReceiptVerifierClient receipt={receipt} initialVerification={verification} />
      </div>
      <SiteFooter />
    </div>
  );
}
