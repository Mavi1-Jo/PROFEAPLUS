import "server-only";
import { createClient } from "@/lib/supabase/server";
import { User } from "@supabase/supabase-js";
import { getCanonicalLegalAcceptanceStatus } from "@/lib/legal/canonical-legal-writer";

export type LegalAcceptanceStatus = {
  ok: boolean;
  missing: Array<"terms" | "privacy" | "teacherResponsibility">;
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

export function isLegalAcceptanceRequiredError(
  error: unknown
): error is LegalAcceptanceRequiredError {
  return (
    error instanceof Error && error.name === "LegalAcceptanceRequiredError"
  );
}

/**
 * Canonical DB-based authority check.
 * Checks canonical_legal_acceptances table (service_role read).
 * user_metadata is non-authoritative and is NOT used here.
 *
 * Fails closed on unexpected DB error.
 */
export async function requireCurrentLegalAcceptance(): Promise<{
  userId: string;
  user: User;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("No autenticado.");
  }

  // DB is the authority -- not metadata
  const status = await getCanonicalLegalAcceptanceStatus(user.id);

  if (!status.ok) {
    throw new LegalAcceptanceRequiredError(status.missing);
  }

  return { userId: user.id, user };
}

export async function withLegalGuard<T>(
  handler: (userId: string, user: User) => Promise<T>
): Promise<T> {
  const { userId, user } = await requireCurrentLegalAcceptance();
  return handler(userId, user);
}