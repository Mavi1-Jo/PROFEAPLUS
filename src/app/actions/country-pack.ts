"use server";

/**
 * PROFE A+ — Country Pack Server Actions
 * Per Prompt Maestro v18 §169, REUSE_MAP #15
 *
 * Provides teacher-facing regionalization and country pack selection,
 * preserving Chile as the GA canonical baseline while allowing pilot
 * adaptation of grading scales, educational vocabulary and ministries.
 */

import { createClient } from "@/lib/supabase/server";
import {
  COUNTRY_PACKS,
  resolveCountryPack,
  type FullCountryPack,
} from "@/lib/country-pack/country-pack-service";
import type { CountryCode } from "@/lib/country-pack/country-pack-types";
import { z } from "zod";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

const SupportedCountryCodeSchema = z.enum(["CL", "MX", "CO", "PE", "AR"]);

export interface CountryPackSummary {
  countryCode: CountryCode;
  countryName: string;
  defaultLocale: string;
  officialCurrency: string;
  status: string;
  gradingScaleName: string;
  minGrade: number;
  passingGrade: number;
  maxGrade: number;
  ministryName: string;
  vocabularySample: Record<string, string>;
}

export interface TeacherCountryPackResult {
  success: boolean;
  activePack: FullCountryPack;
  isConfirmed: boolean;
  availablePacks: CountryPackSummary[];
  error?: string;
}

export interface UpdateCountryPackResult {
  success: boolean;
  activePack?: FullCountryPack;
  error?: string;
}

/**
 * Retrieves the current teacher's country pack and list of supported configurations.
 */
export async function getTeacherCountryPack(): Promise<TeacherCountryPackResult> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    let countryCode: CountryCode = "CL";
    let isConfirmed = false;

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("country_code, country_source")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profile?.country_code && SupportedCountryCodeSchema.safeParse(profile.country_code).success) {
        countryCode = profile.country_code as CountryCode;
        isConfirmed = profile.country_source === "user_confirmed";
      }
    }

    const activePack = resolveCountryPack(countryCode);

    const availablePacks: CountryPackSummary[] = (["CL", "MX", "CO", "PE", "AR"] as CountryCode[]).map((code) => {
      const pack = COUNTRY_PACKS[code];
      return {
        countryCode: code,
        countryName: pack.metadata.country_name,
        defaultLocale: pack.metadata.default_locale,
        officialCurrency: pack.metadata.official_currency,
        status: pack.metadata.status,
        gradingScaleName: pack.grading.default_scale,
        minGrade: pack.grading.minimum_grade,
        passingGrade: pack.grading.passing_grade,
        maxGrade: pack.grading.maximum_grade,
        ministryName: pack.ministry.authority_name,
        vocabularySample: pack.vocabulary,
      };
    });

    return {
      success: true,
      activePack,
      isConfirmed,
      availablePacks,
    };
  } catch (err: unknown) {
    console.error("[CountryPack] Error fetching teacher pack:", safeErrorInfo(err));
    return {
      success: false,
      activePack: resolveCountryPack("CL"),
      isConfirmed: false,
      availablePacks: [],
      error: "Error al obtener la configuración regional",
    };
  }
}

/**
 * Updates the teacher's active Country Pack.
 */
export async function updateTeacherCountryPack(
  newCountryCode: string
): Promise<UpdateCountryPackResult> {
  const parsed = SupportedCountryCodeSchema.safeParse(newCountryCode);
  if (!parsed.success) {
    return {
      success: false,
      error: "Código de país no soportado o inválido",
    };
  }

  const countryCode = parsed.data;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: "Debes iniciar sesión para actualizar tu país",
      };
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        country_code: countryCode,
        country_source: "user_confirmed",
        country_confirmed_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);

    if (updateError) {
      console.error("[CountryPack] Database error updating profile:", safeErrorInfo(updateError));
      return {
        success: false,
        error: updateError.message || "Error al guardar el país en el perfil",
      };
    }

    const activePack = resolveCountryPack(countryCode);

    return {
      success: true,
      activePack,
    };
  } catch (err: unknown) {
    console.error("[CountryPack] Unexpected error updating country pack:", safeErrorInfo(err));
    return {
      success: false,
      error: "Error interno al actualizar la configuración",
    };
  }
}
