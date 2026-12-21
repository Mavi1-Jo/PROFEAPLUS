"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  USER_CONFIRMED_COUNTRY_SOURCE,
  describeAccountCountry,
  parseSupportedCountry,
  type AccountCountryStatus,
} from "@/lib/auth/account-country";
import { revalidatePath } from "next/cache";

export async function getAccountCountryStatus(): Promise<AccountCountryStatus | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("country_code, country_source")
    .eq("user_id", user.id)
    .maybeSingle();
  return describeAccountCountry(data);
}

/**
 * PROFEA-717/718: the teacher confirms or corrects the country of their own account.
 * Origin recorded: user_confirmed. Only supported countries; only the caller's own profile.
 */
export async function confirmAccountCountry(
  formData: FormData
): Promise<{ success: boolean; error?: string; country?: string }> {
  const country = parseSupportedCountry(formData.get("country"));
  if (!country) {
    return { success: false, error: "Selecciona un país disponible." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Debes iniciar sesión para confirmar tu país." };
  }
  try {
    const { data, error } = await createServiceClient()
      .from("profiles")
      .update({
        country_code: country,
        country_source: USER_CONFIRMED_COUNTRY_SOURCE,
        country_confirmed_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)
      .select("user_id");
    if (error || !data || data.length === 0) {
      console.error("[ACCOUNT_COUNTRY_CONFIRM_FAILED]", error?.code ?? "no_profile");
      return { success: false, error: "No pudimos guardar tu país. Intenta nuevamente." };
    }
  } catch {
    return { success: false, error: "No pudimos guardar tu país. Intenta nuevamente." };
  }
  revalidatePath("/app", "layout");
  return { success: true, country };
}
