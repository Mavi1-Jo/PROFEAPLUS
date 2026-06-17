"use server";

import { createClient } from "@/lib/supabase/server";
import { LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION } from "@/lib/legal/legal-versions";

export async function acceptTerms() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "No user" };

  const { error } = await supabase.auth.updateUser({
    data: {
      ...user.user_metadata,
      termsAccepted: true,
      termsAcceptedAt: new Date().toISOString(),
      termsVersion: LEGAL_TERMS_VERSION,
    }
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function acceptPrivacy() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "No user" };

  const { error } = await supabase.auth.updateUser({
    data: {
      ...user.user_metadata,
      privacyAccepted: true,
      privacyAcceptedAt: new Date().toISOString(),
      privacyVersion: LEGAL_PRIVACY_VERSION,
    }
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function acceptTeacherResponsibility() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "No user" };

  const { error } = await supabase.auth.updateUser({
    data: {
      ...user.user_metadata,
      teacherResponsibilityAccepted: true,
      teacherResponsibilityAcceptedAt: new Date().toISOString(),
      teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
    }
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}
