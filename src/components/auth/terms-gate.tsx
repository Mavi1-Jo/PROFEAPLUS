import { createClient } from "@/lib/supabase/server";
import { LEGAL_TERMS_VERSION } from "@/lib/legal/legal-versions";
import { TermsGateClient } from "./terms-gate-client";

export async function TermsGate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const userTermsVersion = user.user_metadata?.termsVersion;
  const termsAccepted = user.user_metadata?.termsAccepted === true;

  if (!termsAccepted || userTermsVersion !== LEGAL_TERMS_VERSION) {
    return <TermsGateClient />;
  }

  return null;
}
