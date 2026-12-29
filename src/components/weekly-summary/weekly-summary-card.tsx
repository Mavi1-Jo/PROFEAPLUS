"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Bell,
  ListTodo,
  ClipboardList,
  MessageCircle,
  Sparkles,
  Loader2,
  CheckCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  Users,
  FileText,
} from "lucide-react";
import {
  generateWeeklySummaryNarrative,
  updateWeeklySummaryStatus,
} from "@/app/actions/weekly-summary";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import type { WeeklySummaryRow, WeeklyCounts } from "@/app/actions/weekly-summary";
import { AI_TRUNCATION_MARKER } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  reviewed: "Revisado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-yellow-50 text-yellow-700 border-yellow-200",
  reviewed: "bg-green-50 text-green-700 border-green-200",
  archived: "bg-gray-50 text-gray-500 border-gray-200",
};

type TopAlert = { id: string; title: string; severity: string; alert_type: string };
type TopTask = { id: string; title: string; priority: string; task_type: string };

function formatDateRange(weekStart: string, weekEnd: string) {
  const start = new Date(weekStart + "T12:00:00");
  const end = new Date(weekEnd + "T12:00:00");
  return `${start.toLocaleDateString("es-CL", { day: "numeric", month: "short" })} — ${end.toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" })}`;
}

function hasCounts(c: WeeklySummaryRow["counts"]): c is WeeklyCounts {
  return typeof c === "object" && c !== null && "evaluations_total" in c;
}

interface WeeklySummaryCardProps {
  summary: WeeklySummaryRow;
  defaultExpanded?: boolean;
}

export function WeeklySummaryCard({
  summary,
  defaultExpanded = false,
}: WeeklySummaryCardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [generatingNarrative, setGeneratingNarrative] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  const counts = hasCounts(summary.counts) ? summary.counts : null;
  const topAlerts = (summary.top_open_alerts as TopAlert[] | null) ?? [];
  const topTasks = (summary.top_open_tasks as TopTask[] | null) ?? [];
  const highlights = summary.highlights ?? [];
  const risks = summary.risks ?? [];
  const recommendedActions = summary.recommended_actions ?? [];

  async function handleGenerateNarrative() {
    if (!requireAuth()) return;
    setGeneratingNarrative(true);

    const currentPayload = JSON.stringify({ summaryId: summary.id });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateWeeklySummaryNarrative(summary.id, undefined, { idempotencyKey: currentKey });
      if (result && "noActivity" in result) {
        toast.info("No hubo actividad esa semana, no hay nada que resumir.");
      } else {
        toast.success("Narrativa generada con IA");
      }
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setGeneratingNarrative(false);
    }
  }

  async function handleStatus(status: string) {
    if (!requireAuth()) return;
    setUpdatingStatus(true);
    try {
      await updateWeeklySummaryStatus(summary.id, status);
      toast.success(`Resumen marcado como ${STATUS_LABELS[status] ?? status}`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="gestionar resumen semanal" />
    <Card className="hover:shadow-sm transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-base font-semibold">
              Semana {formatDateRange(summary.week_start, summary.week_end)}
            </CardTitle>
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full border w-fit ${
                STATUS_COLORS[summary.status] ?? "bg-gray-50 text-gray-500"
              }`}
            >
              {STATUS_LABELS[summary.status] ?? summary.status}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs gap-1"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            {expanded ? "Ocultar" : "Ver detalle"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Deterministic summary text */}
        {summary.summary_text && (
          <p className="text-sm text-muted-foreground leading-relaxed border-l-2 border-border pl-3">
            {summary.summary_text}
          </p>
        )}

        {/* Stat grid — uses counts jsonb when available, falls back to scalars */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatBadge
            icon={<Bell className="w-3.5 h-3.5" />}
            label="Alertas"
            open={counts?.alerts_open ?? summary.alerts_open}
            closed={counts?.alerts_resolved ?? summary.alerts_resolved}
          />
          <StatBadge
            icon={<ListTodo className="w-3.5 h-3.5" />}
            label="Tareas"
            open={counts?.tasks_open ?? summary.tasks_open}
            closed={counts?.tasks_done ?? summary.tasks_done}
          />
          <StatBadge
            icon={<ClipboardList className="w-3.5 h-3.5" />}
            label="Evaluaciones"
            open={counts?.evaluations_total ?? summary.evaluations_active}
            closed={counts?.evaluations_closed ?? summary.evaluations_closed}
          />
          <StatBadge
            icon={<MessageCircle className="w-3.5 h-3.5" />}
            label="Comunicaciones"
            total={counts?.messages_drafted ?? summary.messages_sent}
          />
        </div>

        {/* Expanded detail section */}
        {expanded && (
          <>
            {/* Pedagogical detail grid (Phase F counters) */}
            {counts && (
              <div className="border-t border-border pt-3 space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Indicadores Pedagógicos
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <MiniStat
                    icon={<Users className="w-3.5 h-3.5" />}
                    label="Inasistencias"
                    value={counts.students_absent}
                    alert={counts.students_absent > 0}
                  />
                  <MiniStat
                    icon={<FileText className="w-3.5 h-3.5" />}
                    label="Entregas faltantes"
                    value={counts.submissions_missing}
                    alert={counts.submissions_missing > 0}
                  />
                  <MiniStat
                    icon={<TrendingUp className="w-3.5 h-3.5" />}
                    label="Notas pendientes"
                    value={counts.grades_pending}
                    alert={counts.grades_pending > 0}
                  />
                </div>
              </div>
            )}

            {/* Highlights / Logros */}
            {highlights.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-green-600" /> Logros destacados
                </p>
                <ul className="space-y-0.5">
                  {highlights.map((h, i) => (
                    <li key={i} className="text-xs text-foreground flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Risks */}
            {risks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Riesgos detectados
                </p>
                <ul className="space-y-0.5">
                  {risks.map((r, i) => (
                    <li key={i} className="text-xs text-foreground flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recommended actions */}
            {recommendedActions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                  <ArrowRight className="w-3.5 h-3.5 text-blue-500" /> Acciones recomendadas
                </p>
                <ul className="space-y-0.5">
                  {recommendedActions.map((a, i) => (
                    <li key={i} className="text-xs text-foreground flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Top open alerts (legacy) */}
            {topAlerts.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Alertas abiertas destacadas
                </p>
                <ul className="space-y-0.5">
                  {topAlerts.map((a) => (
                    <li key={a.id} className="text-xs text-foreground flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          a.severity === "critical"
                            ? "bg-red-500"
                            : a.severity === "warning"
                            ? "bg-amber-500"
                            : "bg-blue-400"
                        }`}
                      />
                      {a.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Top open tasks (legacy) */}
            {topTasks.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Tareas pendientes destacadas
                </p>
                <ul className="space-y-0.5">
                  {topTasks.map((t) => (
                    <li key={t.id} className="text-xs text-foreground flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          t.priority === "urgent"
                            ? "bg-red-500"
                            : t.priority === "high"
                            ? "bg-amber-500"
                            : t.priority === "medium"
                            ? "bg-blue-400"
                            : "bg-gray-400"
                        }`}
                      />
                      {t.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Narrative — AI optional */}
            <div className="border-t border-border pt-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1 mb-2">
                <Sparkles className="w-3 h-3" /> Narrativa IA (opcional)
              </p>
              {summary.narrative_text ? (
                <div className="space-y-2">
                  {summary.narrative_text.includes(AI_TRUNCATION_MARKER) && (
                    <ContentLimitNotice />
                  )}
                  <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
                    {summary.narrative_text}
                  </p>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2 text-xs"
                  disabled={generatingNarrative}
                  onClick={handleGenerateNarrative}
                >
                  {generatingNarrative ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Generar narrativa con IA
                </Button>
              )}
            </div>

            {/* Status actions */}
            {summary.status !== "archived" && (
              <div className="flex gap-2 pt-1">
                {summary.status === "draft" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1 text-green-700 border-green-300 hover:bg-green-50"
                    disabled={updatingStatus}
                    onClick={() => handleStatus("reviewed")}
                  >
                    <CheckCircle className="w-3 h-3" />
                    Marcar revisado
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                  disabled={updatingStatus}
                  onClick={() => handleStatus("archived")}
                >
                  <Archive className="w-3 h-3" />
                  Archivar
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
    </>
  );
}

function StatBadge({
  icon,
  label,
  open,
  closed,
  total,
}: {
  icon: React.ReactNode;
  label: string;
  open?: number;
  closed?: number;
  total?: number;
}) {
  return (
    <div className="bg-accent/40 rounded-lg p-2.5 flex flex-col gap-1">
      <div className="flex items-center gap-1 text-muted-foreground text-xs">
        {icon}
        <span>{label}</span>
      </div>
      {total !== undefined ? (
        <span className="text-lg font-bold text-foreground">{total}</span>
      ) : (
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-bold text-foreground">{open}</span>
          <span className="text-xs text-muted-foreground">
            / {(open ?? 0) + (closed ?? 0)} total
          </span>
        </div>
      )}
    </div>
  );
}

function MiniStat({
  icon,
  label,
  value,
  alert,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-lg p-2 flex flex-col gap-0.5 ${
        alert && value > 0 ? "bg-amber-50 border border-amber-200" : "bg-accent/30"
      }`}
    >
      <div className={`flex items-center gap-1 text-xs ${alert && value > 0 ? "text-amber-600" : "text-muted-foreground"}`}>
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <span className={`text-base font-bold ${alert && value > 0 ? "text-amber-700" : "text-foreground"}`}>
        {value}
      </span>
    </div>
  );
}
