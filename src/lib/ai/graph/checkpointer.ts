import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { MemorySaver } from "@langchain/langgraph";
import pg from "pg";

// ─── Validación segura de DATABASE_URL ────────────────────────────────────
// No imprime la URL ni credenciales. Devuelve null si no es utilizable.

function getSafeDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL?.trim();

  if (!raw) {
    console.warn("[AI_CHECKPOINTER_FALLBACK] DATABASE_URL no configurada. Usando MemorySaver.");
    return null;
  }

  try {
    const parsed = new URL(raw);

    if (!["postgresql:", "postgres:"].includes(parsed.protocol)) {
      console.warn("[AI_CHECKPOINTER_FALLBACK] DATABASE_URL no usa protocolo Postgres. Usando MemorySaver.");
      return null;
    }

    if (!parsed.hostname) {
      console.warn("[AI_CHECKPOINTER_FALLBACK] DATABASE_URL sin hostname válido. Usando MemorySaver.");
      return null;
    }

    return raw;
  } catch {
    console.warn("[AI_CHECKPOINTER_FALLBACK] DATABASE_URL mal formada. Usando MemorySaver.");
    return null;
  }
}

// ─── Inicialización ────────────────────────────────────────────────────────

const safeUrl = getSafeDatabaseUrl();

// Mutable — puede degradarse de PostgresSaver a MemorySaver durante ensureSetup()
let activeInstance: PostgresSaver | MemorySaver;

if (safeUrl) {
  const pool = new pg.Pool({
    connectionString: safeUrl,
    max: 1,
    idleTimeoutMillis: 0,
  });
  activeInstance = new PostgresSaver(pool);
} else {
  activeInstance = new MemorySaver();
}

// Devuelve la instancia activa (puede cambiar tras ensureSetup si hay fallback).
// Los workflows deben llamar a getActiveCheckpointer() DESPUÉS de ensureSetup().
export function getActiveCheckpointer(): PostgresSaver | MemorySaver {
  return activeInstance;
}

// Diagnóstico seguro del modo activo — sin exponer credenciales.
export function getCheckpointerModeHint(): {
  mode: "postgres" | "memory";
  reason: string;
} {
  if (activeInstance instanceof PostgresSaver) {
    return {
      mode: "postgres",
      reason:
        "DATABASE_URL válida detectada. PostgresSaver instanciado. Estado real confirmado tras primer uso del grafo.",
    };
  }
  return {
    mode: "memory",
    reason:
      "MemorySaver activo. DATABASE_URL no configurada, inválida, o PostgresSaver falló durante setup(). HITL puede perder estado entre requests en Vercel.",
  };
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
      // Fallback controlado: PostgresSaver no pudo conectar, se usa MemorySaver.
      // Se registra como warn (no error) para evitar overlay crítico en Next.js.
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("[AI_CHECKPOINTER_FALLBACK] PostgresSaver.setup() falló. Usando MemorySaver.", {
        message: msg,
      });
      console.warn(
        "[AI_CHECKPOINTER_FALLBACK] Los informes se generarán sin persistencia entre invocaciones serverless. " +
          "Para persistencia HITL configura DATABASE_URL con el Transaction Pooler de Supabase " +
          "(host: *.pooler.supabase.com, puerto: 6543)."
      );
      activeInstance = new MemorySaver();
      setupDone = true;
      // No relanzar — el grafo usará MemorySaver y la generación continuará
    }
  } else {
    setupDone = true;
  }
}
