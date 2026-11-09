import "server-only";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Canonical legal writer.
 * Uses service_role to bypass RLS and write immutable acceptance rows.
 * INSERT ... ON CONFLICT DO NOTHING ensures:
 *   - first accepted_at is preserved (immutable)
 *   - first acceptance_source is preserved (immutable)
 *   - duplicate attempts are idempotent (no error, no race)
 */

export type CanonicalAcceptanceSource = "signup" | "reacceptance";

interface CanonicalLegalRow {
  user_id: string;
  document_type: "terms" | "privacy" | "teacherResponsibility";
  document_version: string;
  acceptance_source: CanonicalAcceptanceSource;
}

/**
 * Writes canonical legal acceptances for all three documents atomically.
 * Each row is inserted with ON CONFLICT DO NOTHING (immutable semantics).
 * Throws on unexpected DB error so caller can fail closed.
 */
export async function recordAllCanonicalLegalAcceptances(
  userId: string,
  source: CanonicalAcceptanceSource
): Promise<void> {
  const service = createServiceClient();

  const rows: CanonicalLegalRow[] = [
    {
      user_id: userId,
      document_type: "terms",
      document_version: LEGAL_TERMS_VERSION,
      acceptance_source: source,
    },
    {
      user_id: userId,
      document_type: "privacy",
      document_version: LEGAL_PRIVACY_VERSION,
      acceptance_source: source,
    },
    {
      user_id: userId,
      document_type: "teacherResponsibility",
      document_version: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
      acceptance_source: source,
    },
  ];

  // Insert all three with ON CONFLICT DO NOTHING for immutable idempotency.
  // Supabase upsert with ignoreDuplicates=true emits: INSERT ... ON CONFLICT DO NOTHING
  const { error } = await service
    .from("canonical_legal_acceptances")
    .upsert(rows, {
      onConflict: "user_id,document_type,document_version",
      ignoreDuplicates: true,
    });

  if (error) {
    // Log safe diagnostic; do NOT surface to caller (caller uses generic message)
    console.error("[CANONICAL_LEGAL_WRITER_ERROR]", {
      code: error.code,
      hint: error.hint ?? null,
      // message intentionally omitted from client surface
    });
    throw new Error("canonical_legal_write_failed");
  }
}

/**
 * Checks whether a user has current canonical legal acceptances for all three documents.
 * Returns the list of missing document types (empty = all present).
 */
export async function getCanonicalLegalAcceptanceStatus(
  userId: string
): Promise<{ ok: boolean; missing: Array<"terms" | "privacy" | "teacherResponsibility"> }> {
  const service = createServiceClient();

  const { data, error } = await service
    .from("canonical_legal_acceptances")
    .select("document_type, document_version")
    .eq("user_id", userId)
    .in("document_type", ["terms", "privacy", "teacherResponsibility"]);

  if (error) {
    console.error("[CANONICAL_LEGAL_READ_ERROR]", {
      code: error.code,
      hint: error.hint ?? null,
    });
    throw new Error("canonical_legal_read_failed");
  }

  const rows = data ?? [];
  const missing: Array<"terms" | "privacy" | "teacherResponsibility"> = [];

  const hasTerms = rows.some(
    (r) => r.document_type === "terms" && r.document_version === LEGAL_TERMS_VERSION
  );
  const hasPrivacy = rows.some(
    (r) => r.document_type === "privacy" && r.document_version === LEGAL_PRIVACY_VERSION
  );
  const hasResponsibility = rows.some(
    (r) =>
      r.document_type === "teacherResponsibility" &&
      r.document_version === LEGAL_TEACHER_RESPONSIBILITY_VERSION
  );

  if (!hasTerms) missing.push("terms");
  if (!hasPrivacy) missing.push("privacy");
  if (!hasResponsibility) missing.push("teacherResponsibility");

  return { ok: missing.length === 0, missing };
}