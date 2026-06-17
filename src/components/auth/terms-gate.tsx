import { createClient } from "@/lib/supabase/server";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION } from "@/lib/legal/legal-versions";
import { TermsGateClient } from "./terms-gate-client";

export async function TermsGate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const userTermsVersion = user.user_metadata?.termsVersion;
  const termsAccepted = user.user_metadata?.termsAccepted === true;
  
  const userPrivacyVersion = user.user_metadata?.privacyVersion;
  const privacyAccepted = user.user_metadata?.privacyAccepted === true;

  const needsTerms = !termsAccepted || userTermsVersion !== LEGAL_TERMS_VERSION;
  const needsPrivacy = !privacyAccepted || userPrivacyVersion !== LEGAL_PRIVACY_VERSION;

  if (needsTerms || needsPrivacy) {
    return <TermsGateClient needsTerms={needsTerms} needsPrivacy={needsPrivacy} />;
  }

  return null;
}
