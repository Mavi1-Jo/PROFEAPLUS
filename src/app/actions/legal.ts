"use server";

import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { createClient } from "@/lib/supabase/server";
import { recordAllCanonicalLegalAcceptances } from "@/lib/legal/canonical-legal-writer";

const GENERIC_LEGAL_ERROR =
  "No pudimos registrar tu aceptacion. Intentalo nuevamente.";

export async function acceptAllCurrentLegalDocuments(
  input?:
    | {
        termsAccepted?: boolean;
        privacyAccepted?: boolean;
        teacherResponsibilityAccepted?: boolean;
      }
    | FormData
): Promise<{ success: true } | { error: string }> {
  let termsAccepted = false;
  let privacyAccepted = false;
  let teacherResponsibilityAccepted = false;

  if (input instanceof FormData) {
    termsAccepted =
      input.get("termsAccepted") === "true" || input.get("terms") === "true";
    privacyAccepted =
      input.get("privacyAccepted") === "true" || input.get("privacy") === "true";
    teacherResponsibilityAccepted =
      input.get("teacherResponsibilityAccepted") === "true" ||
      input.get("responsibility") === "true";
  } else if (input && typeof input === "object") {
    termsAccepted = input.termsAccepted === true;
    privacyAccepted = input.privacyAccepted === true;
    teacherResponsibilityAccepted = input.teacherResponsibilityAccepted === true;
  }

  if (!termsAccepted || !privacyAccepted || !teacherResponsibilityAccepted) {
    return { error: GENERIC_LEGAL_ERROR };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: GENERIC_LEGAL_ERROR };
  }

  try {
    await recordAllCanonicalLegalAcceptances(user.id, "reacceptance");
    return { success: true };
  } catch (err) {
    console.error("[ACCEPT_ALL_LEGAL_ERROR]", safeErrorInfo(err));
    return { error: GENERIC_LEGAL_ERROR };
  }
}
