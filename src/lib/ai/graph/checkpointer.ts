import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { MemorySaver } from "@langchain/langgraph";
import pg from "pg";

// ─── Validación de DATABASE_URL ────────────────────────────────────────────

function validateDatabaseUrl(raw: string | undefined): {
  valid: boolean;
  reason?: string;
} {
  if (!raw?.trim()) return { valid: false, reason: "DATABASE_URL no está definida" };

  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { valid: false, reason: "DATABASE_URL no es una URL válida" };
  }

  if (!parsed.hostname || parsed.hostname === "base" || parsed.hostname === "localhost") {
    return {
      valid: false,
      reason: `DATABASE_URL tiene un host inválido: "${parsed.hostname}"`,
    };
  }

  if (!parsed.password) {
    return { valid: false, reason: "DATABASE_URL no contiene contraseña" };
  }

  return { valid: true };
}

// ─── Inicialización del checkpointer ──────────────────────────────────────

const rawUrl = process.env.DATABASE_URL?.trim();
const { valid, reason } = validateDatabaseUrl(rawUrl);

type CheckpointerInstance = PostgresSaver | MemorySaver;

let checkpointerInstance: CheckpointerInstance;
let usingPostgres = false;

if (valid && rawUrl) {
  const pool = new pg.Pool({
    connectionString: rawUrl,
    max: 1,
    idleTimeoutMillis: 0,
  });
  checkpointerInstance = new PostgresSaver(pool);
  usingPostgres = true;
} else {
  console.warn(
    `[AI_CHECKPOINTER_WARNING] Usando MemorySaver (sin persistencia entre invocaciones). Razón: ${reason}. ` +
      "Para persistencia completa configura DATABASE_URL con el Transaction Pooler de Supabase " +
      "(host: *.pooler.supabase.com, puerto: 6543, usuario: postgres.PROJECT_REF)."
  );
  checkpointerInstance = new MemorySaver();
  usingPostgres = false;
}

export const checkpointer = checkpointerInstance;
export const isUsingPostgresCheckpointer = usingPostgres;

// ─── Setup ────────────────────────────────────────────────────────────────

let setupDone = false;

export async function ensureSetup(): Promise<void> {
  if (setupDone) return;

  if (checkpointerInstance instanceof PostgresSaver) {
    try {
      await (checkpointerInstance as PostgresSaver).setup();
      setupDone = true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[AI_CHECKPOINTER_ERROR] Fallo al configurar PostgresSaver:", msg);

      // Mapear errores técnicos a mensaje accionable sin exponer secretos
      if (
        msg.includes("password authentication failed") ||
        msg.includes("ENOTFOUND") ||
        msg.includes("ECONNREFUSED") ||
        msg.includes("timeout") ||
        msg.includes("connection")
      ) {
        throw new Error(
          "No se pudo conectar al almacenamiento de informes. " +
            "Verifica que DATABASE_URL en Vercel apunte al Transaction Pooler de Supabase " +
            "(host: *.pooler.supabase.com, puerto: 6543, usuario: postgres.PROJECT_REF)."
        );
      }

      throw new Error(
        "Error al preparar el almacenamiento de informes. Intenta nuevamente o revisa la configuración."
      );
    }
  } else {
    // MemorySaver no requiere setup asíncrono
    setupDone = true;
  }
}
