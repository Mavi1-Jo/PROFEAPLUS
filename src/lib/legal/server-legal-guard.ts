import { createClient } from "@/lib/supabase/server";
import { User } from "@supabase/supabase-js";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "./legal-versions";

export type LegalAcceptanceStatus = {
  ok: boolean;
  missing: Array<"terms" | "privacy" | "teacherResponsibility">;
  versions: {
    terms: string | null;
    privacy: string | null;
    teacherResponsibility: string | null;
  };
};

export class LegalAcceptanceRequiredError extends Error {
  code = "LEGAL_ACCEPTANCE_REQUIRED";
  missing: string[];

  constructor(missing: string[]) {
    super("Para continuar, debes aceptar los documentos legales vigentes de Profe A+.");
    this.name = "LegalAcceptanceRequiredError";
    this.missing = missing;
  }
}

export function isLegalAcceptanceRequiredError(error: unknown): error is LegalAcceptanceRequiredError {
  return error instanceof Error && error.name === "LegalAcceptanceRequiredError";
}

export function checkLegalAcceptanceMetadata(metadata: unknown): LegalAcceptanceStatus {
  const missing: Array<"terms" | "privacy" | "teacherResponsibility"> = [];
  
  const meta = metadata as Record<string, unknown> | null;
  const termsAccepted = meta?.termsAccepted === true && meta?.termsVersion === LEGAL_TERMS_VERSION;
  const privacyAccepted = meta?.privacyAccepted === true && meta?.privacyVersion === LEGAL_PRIVACY_VERSION;
  const teacherResponsibilityAccepted = meta?.teacherResponsibilityAccepted === true && meta?.teacherResponsibilityVersion === LEGAL_TEACHER_RESPONSIBILITY_VERSION;

  if (!termsAccepted) missing.push("terms");
  if (!privacyAccepted) missing.push("privacy");
  if (!teacherResponsibilityAccepted) missing.push("teacherResponsibility");

  return {
    ok: missing.length === 0,
    missing,
    versions: {
      terms: (meta?.termsVersion as string) ?? null,
      privacy: (meta?.privacyVersion as string) ?? null,
      teacherResponsibility: (meta?.teacherResponsibilityVersion as string) ?? null,
    },
  };
}

export async function requireCurrentLegalAcceptance(): Promise<{
  userId: string;
  user: User;
}> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("No autenticado.");
  }

  const status = checkLegalAcceptanceMetadata(user.user_metadata);

  if (!status.ok) {
    throw new LegalAcceptanceRequiredError(status.missing);
  }

  return { userId: user.id, user };
}

export async function withLegalGuard<T>(handler: (userId: string, user: User) => Promise<T>): Promise<T> {
  const { userId, user } = await requireCurrentLegalAcceptance();
  return handler(userId, user);
}
