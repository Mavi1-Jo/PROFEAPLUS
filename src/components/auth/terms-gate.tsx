import { createClient } from "@/lib/supabase/server";
import { getCanonicalLegalAcceptanceStatus } from "@/lib/legal/canonical-legal-writer";
import { TermsGateClient } from "./terms-gate-client";

/**
 * R2 -- TermsGate is now a lightweight informational overlay.
 * The primary gate is the server-side redirect in /app/layout.tsx.
 * This component is preserved for backward compatibility but is now
 * secondary; the layout redirect is the enforcement mechanism.
 */
export async function TermsGate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  let status: { ok: boolean; missing: Array<"terms" | "privacy" | "teacherResponsibility"> };
  try {
    status = await getCanonicalLegalAcceptanceStatus(user.id);
  } catch {
    // DB error: fail closed -- do not render as if acceptance OK
    return null;
  }

  if (status.ok) return null;

  return (
    <TermsGateClient
      needsTerms={status.missing.includes("terms")}
      needsPrivacy={status.missing.includes("privacy")}
      needsResponsibility={status.missing.includes("teacherResponsibility")}
    />
  );
}