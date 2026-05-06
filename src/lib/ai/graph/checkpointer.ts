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

// ─── Inicialización ────────────────────────────────────────────────────────

const rawUrl = process.env.DATABASE_URL?.trim();
const { valid, reason } = validateDatabaseUrl(rawUrl);

// Mutable — puede degradarse de PostgresSaver a MemorySaver durante ensureSetup()
let activeInstance: PostgresSaver | MemorySaver;

if (valid && rawUrl) {
  const pool = new pg.Pool({
    connectionString: rawUrl,
    max: 1,
    idleTimeoutMillis: 0,
  });
  activeInstance = new PostgresSaver(pool);
} else {
  console.warn(
    `[AI_CHECKPOINTER_WARNING] Usando MemorySaver (sin persistencia entre invocaciones). ` +
      `Razón: ${reason}. ` +
      "Para persistencia completa configura DATABASE_URL con el Transaction Pooler de Supabase " +
      "(host: *.pooler.supabase.com, puerto: 6543, usuario: postgres.PROJECT_REF)."
  );
  activeInstance = new MemorySaver();
}

// Devuelve la instancia activa (puede cambiar tras ensureSetup si hay fallback).
// Los workflows deben llamar a getActiveCheckpointer() DESPUÉS de ensureSetup().
export function getActiveCheckpointer(): PostgresSaver | MemorySaver {
  return activeInstance;
}

// ─── Setup ────────────────────────────────────────────────────────────────

let setupDone = false;

export async function ensureSetup(): Promise<void> {
  if (setupDone) return;

  if (activeInstance instanceof PostgresSaver) {
    try {
      await activeInstance.setup();
      setupDone = true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[AI_CHECKPOINTER_ERROR] PostgresSaver.setup() falló:", msg);
      console.warn(
        "[AI_CHECKPOINTER_FALLBACK] Degradando a MemorySaver. " +
          "Los informes/evaluaciones se generarán sin persistencia entre invocaciones serverless. " +
          "Configura DATABASE_URL con el Transaction Pooler de Supabase para persistencia real."
      );
      // Fallback real: cambiar instancia y marcar setup como completo
      activeInstance = new MemorySaver();
      setupDone = true;
      // No relanzar — el grafo usará MemorySaver y la generación continuará
    }
  } else {
    // MemorySaver no requiere setup asíncrono
    setupDone = true;
  }
}
