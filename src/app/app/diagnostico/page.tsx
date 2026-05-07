import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getSystemHealth, type HealthStatus, type HealthCheckItem } from "@/app/actions/system-health";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MinusCircle,
  Activity,
  ShieldCheck,
  Database,
  Brain,
  CreditCard,
  MapPin,
  BarChart3,
} from "lucide-react";

// ─── Status helpers ────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  HealthStatus,
  { label: string; color: string; bg: string; border: string; icon: React.ReactNode }
> = {
  ok: {
    label: "OK",
    color: "text-green-700 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-950/30",
    border: "border-green-200 dark:border-green-800",
    icon: <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" />,
  },
  warning: {
    label: "WARNING",
    color: "text-amber-700 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    border: "border-amber-200 dark:border-amber-800",
    icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />,
  },
  error: {
    label: "ERROR",
    color: "text-red-700 dark:text-red-400",
    bg: "bg-red-50 dark:bg-red-950/30",
    border: "border-red-200 dark:border-red-800",
    icon: <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />,
  },
  skipped: {
    label: "SKIPPED",
    color: "text-slate-500 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-900/30",
    border: "border-slate-200 dark:border-slate-700",
    icon: <MinusCircle className="w-4 h-4 text-slate-400 shrink-0" />,
  },
};

const SECTION_ICONS: Record<string, React.ReactNode> = {
  env: <ShieldCheck className="w-4 h-4" />,
  supabase: <Database className="w-4 h-4" />,
  langgraph: <Brain className="w-4 h-4" />,
  ai: <Activity className="w-4 h-4" />,
  billing: <CreditCard className="w-4 h-4" />,
  routes: <MapPin className="w-4 h-4" />,
  usage: <BarChart3 className="w-4 h-4" />,
};

// ─── Check item card ────────────────────────────────────────────────────────

function CheckCard({ check }: { check: HealthCheckItem }) {
  const cfg = STATUS_CONFIG[check.status];
  return (
    <div className={`rounded-lg border p-4 ${cfg.bg} ${cfg.border}`}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5">{cfg.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground">{check.label}</span>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${cfg.color} ${cfg.bg} border ${cfg.border}`}
            >
              {cfg.label}
            </span>
          </div>
          <p className="text-sm text-foreground/80 mt-1">{check.summary}</p>
          {check.detail && (
            <p className="text-xs text-muted-foreground mt-1 font-mono">{check.detail}</p>
          )}
          {check.recommendation && (
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-2 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900 rounded px-2 py-1">
              💡 {check.recommendation}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Section groupings ──────────────────────────────────────────────────────

const SECTIONS = [
  {
    key: "supabase",
    label: "Supabase",
    ids: ["supabase_url", "supabase_anon_key", "supabase_auth", "supabase_db"],
  },
  {
    key: "langgraph",
    label: "Base de datos avanzada / LangGraph",
    ids: ["database_url", "checkpointer"],
  },
  {
    key: "ai",
    label: "IA (Gemini)",
    ids: ["gemini_key"],
  },
  {
    key: "billing",
    label: "Billing",
    ids: ["mercadopago"],
  },
  {
    key: "routes",
    label: "Rutas críticas",
    ids: ["critical_routes"],
  },
  {
    key: "usage",
    label: "Límites IA y costos",
    ids: ["usage_helpers"],
  },
];

// ─── Page ──────────────────────────────────────────────────────────────────

export default async function DiagnosticoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let report: Awaited<ReturnType<typeof getSystemHealth>> | null = null;
  let loadError: string | null = null;

  try {
    report = await getSystemHealth();
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Error al cargar el diagnóstico.";
  }

  const overall = report?.overallStatus;
  const overallCfg = overall ? STATUS_CONFIG[overall] : null;

  return (
    <div className="space-y-8 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <Activity className="w-7 h-7 text-primary" />
          Diagnóstico del Sistema
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Estado interno de servicios y configuración. No se muestran secretos ni contraseñas —
          solo estado, formato y longitud.
        </p>
      </div>

      {/* Error loading */}
      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-red-700 dark:text-red-400">Error al cargar diagnóstico</p>
            <p className="text-sm text-red-600 dark:text-red-300 mt-1">{loadError}</p>
          </div>
        </div>
      )}

      {report && (
        <>
          {/* Overall status */}
          {overallCfg && (
            <Card className={`border-2 ${overallCfg.border}`}>
              <CardContent className={`pt-6 pb-5 ${overallCfg.bg} rounded-xl`}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full flex items-center justify-center bg-white/60 dark:bg-black/20 border border-current/20">
                    {overall === "ok" && <CheckCircle2 className="w-6 h-6 text-green-600" />}
                    {overall === "warning" && <AlertTriangle className="w-6 h-6 text-amber-600" />}
                    {overall === "error" && <XCircle className="w-6 h-6 text-red-600" />}
                  </div>
                  <div>
                    <p className={`text-lg font-bold ${overallCfg.color}`}>
                      {overall === "ok" && "Sistema operativo"}
                      {overall === "warning" && "Sistema operativo con advertencias"}
                      {overall === "error" && "Se requieren acciones correctivas"}
                    </p>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {report.checks.filter((c) => c.status === "ok").length} OK ·{" "}
                      {report.checks.filter((c) => c.status === "warning").length} WARNING ·{" "}
                      {report.checks.filter((c) => c.status === "error").length} ERROR ·{" "}
                      {report.checks.filter((c) => c.status === "skipped").length} SKIPPED
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-4">
                  Entorno:{" "}
                  <span className="font-mono font-semibold">{report.environment}</span>
                  {" · "}Generado:{" "}
                  <span className="font-mono">
                    {new Date(report.generatedAt).toLocaleString("es-CL", {
                      dateStyle: "short",
                      timeStyle: "medium",
                    })}
                  </span>
                </p>
              </CardContent>
            </Card>
          )}

          {/* Sections */}
          {SECTIONS.map((section) => {
            const sectionChecks = report.checks.filter((c) => section.ids.includes(c.id));
            if (sectionChecks.length === 0) return null;

            const sectionStatus = sectionChecks.some((c) => c.status === "error")
              ? "error"
              : sectionChecks.some((c) => c.status === "warning")
              ? "warning"
              : "ok";
            const sectionIcon = SECTION_ICONS[section.key];

            return (
              <Card key={section.key} className="shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className={STATUS_CONFIG[sectionStatus].color}>{sectionIcon}</span>
                    {section.label}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sectionChecks.map((check) => (
                    <CheckCard key={check.id} check={check} />
                  ))}
                </CardContent>
              </Card>
            );
          })}

          {/* Footer note */}
          <div className="text-xs text-muted-foreground text-center pb-4 border-t border-border pt-4">
            Este diagnóstico es solo para uso interno del administrador. No se almacenan ni
            transmiten secretos. Recarga la página para actualizar el estado.
          </div>
        </>
      )}
    </div>
  );
}
