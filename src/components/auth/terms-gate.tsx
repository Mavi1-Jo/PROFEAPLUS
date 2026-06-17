import { createClient } from "@/lib/supabase/server";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";
import { TermsGateClient } from "./terms-gate-client";

export async function TermsGate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const userTermsVersion = user.user_metadata?.termsVersion;
  const termsAccepted = user.user_metadata?.termsAccepted === true;
  
  const userPrivacyVersion = user.user_metadata?.privacyVersion;
  const privacyAccepted = user.user_metadata?.privacyAccepted === true;

  const userResponsibilityVersion = user.user_metadata?.teacherResponsibilityVersion;
  const responsibilityAccepted = user.user_metadata?.teacherResponsibilityAccepted === true;

  const needsTerms = !termsAccepted || userTermsVersion !== LEGAL_TERMS_VERSION;
  const needsPrivacy = !privacyAccepted || userPrivacyVersion !== LEGAL_PRIVACY_VERSION;
  const needsResponsibility = !responsibilityAccepted || userResponsibilityVersion !== LEGAL_TEACHER_RESPONSIBILITY_VERSION;

  if (needsTerms || needsPrivacy || needsResponsibility) {
    return <TermsGateClient needsTerms={needsTerms} needsPrivacy={needsPrivacy} needsResponsibility={needsResponsibility} />;
  }

  return null;
}
