"use server";

import { createClient } from "@/lib/supabase/server";
import { getCheckpointerModeHint } from "@/lib/ai/graph/checkpointer";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

// ─── Types ─────────────────────────────────────────────────────────────────

export type HealthStatus = "ok" | "warning" | "error" | "skipped";

export interface HealthCheckItem {
  id: string;
  label: string;
  status: HealthStatus;
  summary: string;
  detail?: string;
  recommendation?: string;
}

export interface SystemHealthReport {
  generatedAt: string;
  environment: string;
  overallStatus: HealthStatus;
  checks: HealthCheckItem[];
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function redactLength(value: string | undefined | null): string {
  if (!value) return "MISSING";
  return `${value.length} caracteres`;
}

function redactUrlHost(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname;
    // Redact middle of host to avoid leaking project ref
    if (host.length > 12) {
      const parts = host.split(".");
      if (parts.length >= 3) {
        const ref = parts[0];
        const safe = ref.length > 8 ? `${ref.slice(0, 4)}...${ref.slice(-3)}` : ref;
        return `${safe}.${parts.slice(1).join(".")}`;
      }
    }
    return host;
  } catch {
    return "[URL inválida]";
  }
}

function overallFromChecks(checks: HealthCheckItem[]): HealthStatus {
  if (checks.some((c) => c.status === "error")) return "error";
  if (checks.some((c) => c.status === "warning")) return "warning";
  return "ok";
}

// ─── Route verification ─────────────────────────────────────────────────────

interface RouteSpec {
  route: string;
  critical: boolean;
  srcPath: string;
}

const ROUTE_SPECS: RouteSpec[] = [
  { route: "/app", critical: true, srcPath: "src/app/app/page.tsx" },
  { route: "/app/cursos", critical: true, srcPath: "src/app/app/cursos/page.tsx" },
  { route: "/app/evaluaciones", critical: true, srcPath: "src/app/app/evaluaciones/page.tsx" },
  { route: "/app/alertas", critical: true, srcPath: "src/app/app/alertas/page.tsx" },
  { route: "/app/informes", critical: true, srcPath: "src/app/app/informes/page.tsx" },
  { route: "/app/evaluar", critical: true, srcPath: "src/app/app/evaluar/page.tsx" },
  { route: "/app/pendientes", critical: false, srcPath: "src/app/app/pendientes/page.tsx" },
  { route: "/app/comunicaciones", critical: false, srcPath: "src/app/app/comunicaciones/page.tsx" },
  { route: "/app/reforzamiento", critical: false, srcPath: "src/app/app/reforzamiento/page.tsx" },
  { route: "/app/revision-pedagogica", critical: false, srcPath: "src/app/app/revision-pedagogica/page.tsx" },
  { route: "/app/documentos-institucionales", critical: false, srcPath: "src/app/app/documentos-institucionales/page.tsx" },
  { route: "/login", critical: true, srcPath: "src/app/login/page.tsx" },
  { route: "/reset-password", critical: true, srcPath: "src/app/reset-password/page.tsx" },
];

function checkCriticalRoutes(projectRoot: string): HealthCheckItem {
  // Try build manifest first (works in both dev-build and Vercel production)
  const manifestPath = join(projectRoot, ".next", "server", "app-paths-manifest.json");
  if (existsSync(manifestPath)) {
    try {
      const manifest: Record<string, string> = JSON.parse(readFileSync(manifestPath, "utf-8"));
      const builtKeys = Object.keys(manifest);
      const missing = ROUTE_SPECS.filter(
        (r) => !builtKeys.some((k) => k === r.route || k === `${r.route}/` || k.startsWith(r.route + "/"))
      );
      const criticalMissing = missing.filter((r) => r.critical);

      if (criticalMissing.length === 0 && missing.length === 0) {
        return {
          id: "critical_routes",
          label: "Rutas críticas",
          status: "ok",
          summary: `${ROUTE_SPECS.length}/${ROUTE_SPECS.length} rutas verificadas en build.`,
        };
      }
      if (criticalMissing.length > 0) {
        return {
          id: "critical_routes",
          label: "Rutas críticas",
          status: "error",
          summary: `Rutas críticas faltantes en build.`,
          detail: criticalMissing.map((r) => r.route).join(", "),
          recommendation: "Ejecuta npm run build para identificar el error de compilación.",
        };
      }
      return {
        id: "critical_routes",
        label: "Rutas críticas",
        status: "warning",
        summary: `${missing.length} ruta(s) secundaria(s) no encontradas en build.`,
        detail: missing.map((r) => r.route).join(", "),
      };
    } catch {
      // fall through to source check
    }
  }

  // Fallback: check source files directly (works in dev without build)
  try {
    const missing = ROUTE_SPECS.filter((r) => !existsSync(join(projectRoot, r.srcPath)));
    const criticalMissing = missing.filter((r) => r.critical);

    if (criticalMissing.length === 0 && missing.length === 0) {
      return {
        id: "critical_routes",
        label: "Rutas críticas",
        status: "ok",
        summary: `${ROUTE_SPECS.length}/${ROUTE_SPECS.length} archivos fuente verificados.`,
      };
    }
    if (criticalMissing.length > 0) {
      return {
        id: "critical_routes",
        label: "Rutas críticas",
        status: "error",
        summary: "Archivos fuente de rutas críticas faltantes.",
        detail: criticalMissing.map((r) => r.route).join(", "),
      };
    }
    return {
      id: "critical_routes",
      label: "Rutas críticas",
      status: "warning",
      summary: `${missing.length} fuente(s) secundaria(s) no encontradas.`,
      detail: missing.map((r) => r.route).join(", "),
    };
  } catch {
    return {
      id: "critical_routes",
      label: "Rutas críticas",
      status: "skipped",
      summary: "Verificación de rutas no disponible en este entorno.",
      recommendation: "Ejecuta npm run build y verifica que no haya errores de compilación.",
    };
  }
}

// ─── Main health check ─────────────────────────────────────────────────────

export async function getSystemHealth(): Promise<SystemHealthReport> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const checks: HealthCheckItem[] = [];
  const nodeEnv = process.env.NODE_ENV || "unknown";
  const vercelEnv = process.env.VERCEL_ENV;
  const environment = vercelEnv || nodeEnv;

  // ── 1. Supabase URL ──────────────────────────────────────────────────────
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    checks.push({
      id: "supabase_url",
      label: "Supabase URL",
      status: "error",
      summary: "NEXT_PUBLIC_SUPABASE_URL no configurada.",
      recommendation: "Configura NEXT_PUBLIC_SUPABASE_URL en Vercel y en .env.local.",
    });
  } else if (!supabaseUrl.startsWith("https://") || !supabaseUrl.includes(".supabase.co")) {
    checks.push({
      id: "supabase_url",
      label: "Supabase URL",
      status: "warning",
      summary: "Variable presente pero formato no reconocido.",
      detail: redactUrlHost(supabaseUrl),
    });
  } else {
    checks.push({
      id: "supabase_url",
      label: "Supabase URL",
      status: "ok",
      summary: "Configurada con formato correcto.",
      detail: redactUrlHost(supabaseUrl),
    });
  }

  // ── 2. Supabase Anon Key ─────────────────────────────────────────────────
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anonKey) {
    checks.push({
      id: "supabase_anon_key",
      label: "Supabase Anon Key",
      status: "error",
      summary: "NEXT_PUBLIC_SUPABASE_ANON_KEY no configurada.",
      recommendation: "Configura en Vercel y en .env.local.",
    });
  } else if (anonKey.length < 50) {
    checks.push({
      id: "supabase_anon_key",
      label: "Supabase Anon Key",
      status: "warning",
      summary: "Presente pero longitud sospechosa.",
      detail: redactLength(anonKey),
      recommendation: "Verifica que sea el JWT anon de Supabase.",
    });
  } else {
    checks.push({
      id: "supabase_anon_key",
      label: "Supabase Anon Key",
      status: "ok",
      summary: "Configurada.",
      detail: redactLength(anonKey),
    });
  }

  // ── 3. Auth / sesión activa ──────────────────────────────────────────────
  if (authError || !user) {
    checks.push({
      id: "supabase_auth",
      label: "Supabase Auth / Sesión",
      status: "error",
      summary: "No se pudo verificar la sesión.",
      detail: authError?.message,
      recommendation: "Verifica la configuración de Auth en Supabase Dashboard.",
    });
  } else {
    const safeUid = `${user.id.slice(0, 8)}...`;
    checks.push({
      id: "supabase_auth",
      label: "Supabase Auth / Sesión",
      status: "ok",
      summary: "Sesión activa y verificada.",
      detail: `user.id: ${safeUid}`,
    });
  }

  // ── 4. Supabase DB (consulta de lectura segura) ──────────────────────────
  try {
    const { error: dbError } = await supabase
      .from("courses")
      .select("id", { count: "exact", head: true });
    if (dbError) {
      checks.push({
        id: "supabase_db",
        label: "Supabase DB (lectura)",
        status: "warning",
        summary: "Responde pero con error en la consulta.",
        detail: dbError.message,
        recommendation: "Verifica RLS y que la tabla 'courses' exista.",
      });
    } else {
      checks.push({
        id: "supabase_db",
        label: "Supabase DB (lectura)",
        status: "ok",
        summary: "Consulta a tabla 'courses' responde correctamente.",
      });
    }
  } catch (e) {
    checks.push({
      id: "supabase_db",
      label: "Supabase DB (lectura)",
      status: "error",
      summary: "Error de conexión a Supabase.",
      detail: e instanceof Error ? e.message : String(e),
      recommendation: "Verifica NEXT_PUBLIC_SUPABASE_URL y conectividad de red.",
    });
  }

  // ── 5. DATABASE_URL (LangGraph checkpointer) ─────────────────────────────
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    checks.push({
      id: "database_url",
      label: "DATABASE_URL (LangGraph)",
      status: "skipped",
      summary: "No configurada. Modo simple de informes activo.",
      detail: "LangGraph usará MemorySaver. HITL puede perder estado en serverless.",
      recommendation:
        "Para HITL estable: configura DATABASE_URL con Transaction Pooler de Supabase (host: *.pooler.supabase.com, puerto: 6543, usuario: postgres.<project-ref>).",
    });
  } else if (dbUrl !== process.env.DATABASE_URL) {
    checks.push({
      id: "database_url",
      label: "DATABASE_URL (LangGraph)",
      status: "warning",
      summary: "DATABASE_URL tiene espacios o saltos de línea al inicio/fin.",
      recommendation: "Limpia espacios extra en la variable de entorno.",
    });
  } else {
    try {
      const u = new URL(dbUrl);
      const host = u.hostname.toLowerCase();
      const port = u.port || "5432";
      const username = u.username || "";
      const safeHost = host.length > 30 ? `${host.slice(0, 12)}...${host.slice(-12)}` : host;
      const detail = `host: ${safeHost}, puerto: ${port}`;

      if (host.startsWith("db.") && port === "5432") {
        checks.push({
          id: "database_url",
          label: "DATABASE_URL (LangGraph)",
          status: "warning",
          summary: "Conexión directa (puerto 5432). No recomendada para Vercel/serverless.",
          detail,
          recommendation:
            "Usa Transaction Pooler: host *.pooler.supabase.com, puerto 6543, usuario postgres.<project-ref>?pgbouncer=true.",
        });
      } else if (host.includes("pooler.supabase.com") && port === "6543") {
        const hasProjectRef = username.includes(".");
        if (!hasProjectRef) {
          checks.push({
            id: "database_url",
            label: "DATABASE_URL (LangGraph)",
            status: "warning",
            summary: "Pooler detectado pero usuario sin project ref.",
            detail,
            recommendation: "El usuario del Pooler debe ser postgres.<project-ref> (con punto).",
          });
        } else {
          checks.push({
            id: "database_url",
            label: "DATABASE_URL (LangGraph)",
            status: "ok",
            summary: "Transaction Pooler configurado correctamente.",
            detail,
          });
        }
      } else if (host.includes("pooler.supabase.com")) {
        checks.push({
          id: "database_url",
          label: "DATABASE_URL (LangGraph)",
          status: "warning",
          summary: `Pooler detectado pero puerto ${port} (se esperaba 6543).`,
          detail,
          recommendation: "Usa puerto 6543 para Transaction Pooler.",
        });
      } else {
        checks.push({
          id: "database_url",
          label: "DATABASE_URL (LangGraph)",
          status: "warning",
          summary: "Formato de host no reconocido.",
          detail,
          recommendation: "Verifica que el host sea *.pooler.supabase.com y puerto 6543.",
        });
      }
    } catch {
      checks.push({
        id: "database_url",
        label: "DATABASE_URL (LangGraph)",
        status: "error",
        summary: "URL mal formada — no se puede parsear.",
        recommendation: "Formato: postgresql://postgres.<ref>:<pass>@host:6543/postgres?pgbouncer=true",
      });
    }
  }

  // ── 6. Checkpointer mode ─────────────────────────────────────────────────
  try {
    const hint = getCheckpointerModeHint();
    if (hint.mode === "postgres") {
      checks.push({
        id: "checkpointer",
        label: "Checkpointer LangGraph",
        status: "ok",
        summary: "PostgresSaver activo. HITL completo disponible.",
        detail: hint.reason,
      });
    } else {
      checks.push({
        id: "checkpointer",
        label: "Checkpointer LangGraph",
        status: "warning",
        summary: "MemorySaver activo. HITL puede perder estado en serverless.",
        detail: hint.reason,
        recommendation:
          "Configura DATABASE_URL con Transaction Pooler para HITL estable. Modo simple de informes funciona igual.",
      });
    }
  } catch (e) {
    checks.push({
      id: "checkpointer",
      label: "Checkpointer LangGraph",
      status: "warning",
      summary: "No se pudo obtener el estado del checkpointer.",
      detail: e instanceof Error ? e.message : String(e),
    });
  }

  // ── 7. Gemini API Key ────────────────────────────────────────────────────
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    checks.push({
      id: "gemini_key",
      label: "Gemini API Key",
      status: "error",
      summary: "GEMINI_API_KEY no configurada. Todas las funciones IA fallarán.",
      recommendation: "Configura GEMINI_API_KEY en Vercel and en .env.local (Google AI Studio).",
    });
  } else if (geminiKey.length < 20) {
    checks.push({
      id: "gemini_key",
      label: "Gemini API Key",
      status: "warning",
      summary: "Presente pero longitud sospechosa.",
      detail: redactLength(geminiKey),
      recommendation: "Verifica que la clave sea válida en Google AI Studio.",
    });
  } else {
    checks.push({
      id: "gemini_key",
      label: "Gemini API Key",
      status: "ok",
      summary: "Configurada. Prueba real omitida para evitar consumo de cuota.",
      detail: redactLength(geminiKey),
      recommendation: "Para verificar funcionamiento, genera un informe de prueba en /app/informes.",
    });
  }

  // ── 8. Mercado Pago ──────────────────────────────────────────────────────
  const mpToken = process.env.MP_ACCESS_TOKEN;
  const mpWebhookSecret = process.env.MP_WEBHOOK_SECRET;
  const appUrl = process.env.APP_URL;

  // Check Token
  if (!mpToken) {
    checks.push({
      id: "mercadopago_token",
      label: "Mercado Pago (Token)",
      status: "warning",
      summary: "MP_ACCESS_TOKEN no configurado. Billing desactivado.",
      recommendation: "Configura MP_ACCESS_TOKEN para habilitar pagos.",
    });
  } else if (mpToken.startsWith("TEST-") || mpToken.startsWith("test-")) {
    checks.push({
      id: "mercadopago_token",
      label: "Mercado Pago (Token)",
      status: "warning",
      summary: "Token TEST detectado.",
      detail: redactLength(mpToken),
      recommendation: "Usar token LIVE para producción real.",
    });
  } else {
    checks.push({
      id: "mercadopago_token",
      label: "Mercado Pago (Token)",
      status: "ok",
      summary: "Token configurado.",
      detail: redactLength(mpToken),
    });
  }

  // Check Webhook Secret
  if (!mpWebhookSecret) {
    checks.push({
      id: "mercadopago_webhook_secret",
      label: "Mercado Pago (Webhook Secret)",
      status: "warning",
      summary: "MP_WEBHOOK_SECRET no configurada. Webhooks sin firma HMAC.",
      recommendation: "Configura MP_WEBHOOK_SECRET para go-live real.",
    });
  } else {
    checks.push({
      id: "mercadopago_webhook_secret",
      label: "Mercado Pago (Webhook Secret)",
      status: "ok",
      summary: "Secret de webhook configurado para HMAC.",
      detail: redactLength(mpWebhookSecret),
    });
  }

  // Check APP_URL
  if (!appUrl) {
    checks.push({
      id: "app_url",
      label: "APP_URL (Configuración)",
      status: "error",
      summary: "APP_URL no configurada.",
      recommendation: "Requerida para callbacks de Mercado Pago.",
    });
  } else {
    checks.push({
      id: "app_url",
      label: "APP_URL (Configuración)",
      status: "ok",
      summary: "APP_URL configurada.",
      detail: appUrl,
    });
  }

  // ── 9. Critical routes ───────────────────────────────────────────────────
  const projectRoot = process.cwd();
  checks.push(checkCriticalRoutes(projectRoot));

  // ── 10. Usage helpers ────────────────────────────────────────────────────
  try {
    const usagePath = join(projectRoot, "src", "lib", "usage.ts");
    if (!existsSync(usagePath)) {
      checks.push({
        id: "usage_helpers",
        label: "Límites IA (usage.ts)",
        status: "error",
        summary: "src/lib/usage.ts no encontrado.",
        recommendation: "El archivo de límites IA es obligatorio.",
      });
    } else {
      const content = readFileSync(usagePath, "utf-8");
      const hasConsume = content.includes("consumeUsageOrThrow");
      const hasRecord = content.includes("recordUsageEvent");
      const hasAssert = content.includes("assertWithinPlanLimit");
      if (hasConsume && hasRecord) {
        checks.push({
          id: "usage_helpers",
          label: "Límites IA (usage.ts)",
          status: "ok",
          summary: "consumeUsageOrThrow y recordUsageEvent presentes.",
          detail: hasAssert ? "assertWithinPlanLimit también disponible (legacy)." : undefined,
        });
      } else {
        checks.push({
          id: "usage_helpers",
          label: "Límites IA (usage.ts)",
          status: "warning",
          summary: "Helpers de uso parcialmente presentes.",
          detail: `consumeUsageOrThrow: ${hasConsume ? "✓" : "✗"}, recordUsageEvent: ${hasRecord ? "✓" : "✗"}`,
        });
      }
    }
  } catch (e) {
    checks.push({
      id: "usage_helpers",
      label: "Límites IA (usage.ts)",
      status: "skipped",
      summary: "No se pudo verificar en este entorno.",
      detail: e instanceof Error ? e.message : undefined,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    environment,
    overallStatus: overallFromChecks(checks),
    checks,
  };
}
