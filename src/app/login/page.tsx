import { LoginClient } from "@/components/LoginClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { primusCredentials } from "@/lib/secrets";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const creds = primusCredentials();
  const mode = creds.live ? "live" : "preview";

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader mode={mode} />
      <div className="flex-1">
        <LoginClient />
      </div>
      <SiteFooter />
    </div>
  );
}
