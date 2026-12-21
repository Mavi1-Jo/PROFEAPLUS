import { Client as PgClient } from "pg";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";

/**
 * Siembra la aceptación legal canónica (autoridad R2) en la base LOCAL de pruebas.
 * `user_metadata` ya no basta: sin estas filas /app redirige a /reaceptar-terminos.
 */
export async function seedCanonicalLegal(dbUrl: string, userIds: string[]): Promise<void> {
  const host = new URL(dbUrl).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("seedCanonicalLegal solo se permite contra una base local.");
  }
  const pg = new PgClient({ connectionString: dbUrl });
  await pg.connect();
  try {
    for (const userId of userIds) {
      await pg.query(
        `INSERT INTO public.canonical_legal_acceptances (user_id, document_type, document_version, acceptance_source)
         VALUES ($1, 'terms', $2, 'signup'), ($1, 'privacy', $3, 'signup'), ($1, 'teacherResponsibility', $4, 'signup')
         ON CONFLICT (user_id, document_type, document_version) DO NOTHING`,
        [userId, LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION, LEGAL_TEACHER_RESPONSIBILITY_VERSION]
      );
    }
  } finally {
    await pg.end();
  }
}
