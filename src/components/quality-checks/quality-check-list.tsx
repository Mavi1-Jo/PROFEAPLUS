"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Archive,
  Trash2,
  Copy,
  Clock,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  PlayCircle,
} from "lucide-react";
import Link from "next/link";
import { updateQualityCheckStatus, deleteQualityCheck } from "@/app/actions/quality-checks";
import type { QualityCheck, QualityCheckFinding } from "@/app/actions/quality-checks";
import { hasStorageLimitNotice } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

const RISK_LABELS: Record<string, string> = {
  low: "Bajo riesgo",
  medium: "Riesgo medio",
  high: "Alto riesgo",
};

const RISK_COLORS: Record<string, string> = {
  low: "bg-green-100 text-green-700",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

const RISK_ICONS: Record<string, React.ElementType> = {
  low: ShieldCheck,
  medium: ShieldAlert,
  high: ShieldX,
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  reviewed: "Revisado",
  applied: "Aplicado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  reviewed: "bg-blue-100 text-blue-700",
  applied: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-400",
};

const SOURCE_LABELS: Record<string, string> = {
  custom: "Texto personalizado",
  message: "Comunicación",
  reinforcement: "Reforzamiento",
  resource: "Recurso pedagógico",
  question: "Pregunta",
  report: "Informe",
  weekly_summary: "Resumen semanal",
};

const SEVERITY_COLORS: Record<string, string> = {
  low: "text-blue-600",
  medium: "text-amber-600",
  high: "text-red-600",
};

const CHECKLIST_LABELS: Record<string, string> = {
  clarity: "Claridad",
  empathy: "Empatía",
  privacy: "Privacidad",
  inclusion: "Inclusión",
  non_diagnostic: "Sin diagnóstico",
  pedagogical_alignment: "Coherencia pedagógica",
  actionable: "Acciones concretas",
};

interface QualityCheckListProps {
  checks: QualityCheck[];
}

export function QualityCheckList({ checks }: QualityCheckListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  async function handleStatus(id: string, status: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await updateQualityCheckStatus(id, status);
      toast.success(`Estado actualizado a "${STATUS_LABELS[status] ?? status}"`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al actualizar");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!requireAuth()) return;
    if (!confirm(`¿Eliminar la revisión "${title}"?`)) return;
    setLoadingId(id);
    try {
      await deleteQualityCheck(id);
      toast.success("Revisión eliminada");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingId(null);
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text).then(() => {
      toast.success("Texto copiado al portapapeles");
    }).catch(() => {
      toast.error("No se pudo copiar el texto");
    });
  }

  if (checks.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <ShieldCheck className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <p className="text-sm font-medium text-foreground">Aún no hay revisiones pedagógicas</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Pega cualquier texto (guía, mensaje, recurso) en el formulario de arriba y la IA lo revisará
          por claridad, privacidad, inclusión y coherencia pedagógica.
        </p>
        <Link
          href="/app/demo-piloto"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <PlayCircle className="w-3.5 h-3.5" />
          Ver ejemplo en la demo
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="gestionar revisiones pedagógicas"
      />
      <div className="space-y-3">
        {checks.map((check) => {
          const expanded = expandedId === check.id;
          const RiskIcon = RISK_ICONS[check.risk_level] ?? ShieldCheck;
          const findings = (check.findings ?? []) as QualityCheckFinding[];
          const checklistEntries = Object.entries(check.checklist ?? {});
          const checklistPassed = checklistEntries.filter(([, v]) => v.passed).length;

          return (
            <div key={check.id} className="border rounded-lg p-4 bg-card space-y-3">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <RiskIcon className={`w-4 h-4 shrink-0 mt-0.5 ${check.risk_level === "low" ? "text-green-600" : check.risk_level === "high" ? "text-red-600" : "text-amber-600"}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug">{check.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {SOURCE_LABELS[check.source_type] ?? check.source_type}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  {check.status !== "archived" && (
                    <Button
                      type="button" size="sm" variant="ghost"
                      className="h-7 px-2 text-xs text-muted-foreground"
                      disabled={loadingId === check.id}
                      onClick={() => handleStatus(check.id, "archived")}
                      title="Archivar"
                    >
                      <Archive className="w-3 h-3" />
                    </Button>
                  )}
                  <Button
                    type="button" size="sm" variant="ghost"
                    className="h-7 px-2 text-xs text-red-500 hover:text-red-600 hover:bg-red-50"
                    disabled={loadingId === check.id}
                    onClick={() => handleDelete(check.id, check.title)}
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>

              {/* Badges */}
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={`px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${RISK_COLORS[check.risk_level] ?? "bg-gray-100 text-gray-600"}`}>
                  <RiskIcon className="w-3 h-3" />
                  {RISK_LABELS[check.risk_level] ?? check.risk_level}
                </span>
                {check.overall_score != null && (
                  <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                    Score: {check.overall_score.toFixed(1)}/5.0
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[check.status] ?? "bg-gray-100"}`}>
                  {STATUS_LABELS[check.status] ?? check.status}
                </span>
                {checklistEntries.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">
                    Checklist: {checklistPassed}/{checklistEntries.length}
                  </span>
                )}
              </div>

              {/* Status actions */}
              {check.status === "draft" && (
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1"
                    disabled={loadingId === check.id}
                    onClick={() => handleStatus(check.id, "reviewed")}
                  >
                    <CheckCircle className="w-3 h-3" /> Marcar revisado
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1"
                    disabled={loadingId === check.id}
                    onClick={() => handleStatus(check.id, "applied")}
                  >
                    <CheckCircle className="w-3 h-3 text-green-600" /> Marcar aplicado
                  </Button>
                </div>
              )}
              {check.status === "reviewed" && (
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1"
                  disabled={loadingId === check.id}
                  onClick={() => handleStatus(check.id, "applied")}
                >
                  <CheckCircle className="w-3 h-3 text-green-600" /> Marcar aplicado
                </Button>
              )}

              {/* Expand / collapse */}
              <div>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : check.id)}
                  className="text-xs text-primary underline flex items-center gap-1"
                >
                  {expanded ? <><ChevronUp className="w-3 h-3" /> Ocultar detalle</> : <><ChevronDown className="w-3 h-3" /> Ver hallazgos y sugerencias</>}
                </button>

                {expanded && (
                  <div className="mt-3 space-y-4">
                    {/* Checklist */}
                    {checklistEntries.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">Checklist pedagógico</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {checklistEntries.map(([key, val]) => (
                            <div key={key} className="flex items-start gap-1.5 text-xs">
                              <span className={val.passed ? "text-green-600 font-bold" : "text-red-500 font-bold"}>
                                {val.passed ? "✓" : "✗"}
                              </span>
                              <div>
                                <span className="font-medium">{CHECKLIST_LABELS[key] ?? key}</span>
                                {val.note && <span className="text-muted-foreground"> — {val.note}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Findings */}
                    {findings.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground">Hallazgos ({findings.length})</p>
                        <ul className="space-y-2">
                          {findings.map((f, i) => (
                            <li key={i} className="text-xs space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className={`font-semibold ${SEVERITY_COLORS[f.severity] ?? "text-muted-foreground"}`}>
                                  {f.severity === "high" ? "●" : f.severity === "medium" ? "◐" : "○"}
                                </span>
                                <span className="font-medium capitalize">{f.category}</span>
                                <span className="text-muted-foreground">—</span>
                                <span>{f.issue}</span>
                              </div>
                              {f.recommendation && (
                                <p className="text-muted-foreground pl-4">Sugerencia: {f.recommendation}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Suggestions */}
                    {(check.suggestions ?? []).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">Acciones sugeridas</p>
                        <ul className="space-y-1">
                          {(check.suggestions ?? []).map((s, i) => (
                            <li key={i} className="text-xs flex items-start gap-2">
                              <span className="w-4 h-4 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 font-semibold text-[10px]">
                                {i + 1}
                              </span>
                              <div>
                                <span className="font-medium">{s.action}</span>
                                {s.reason && <span className="text-muted-foreground"> — {s.reason}</span>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Improved text */}
                    {check.improved_text && (
                      <div className="space-y-2">
                        {hasStorageLimitNotice(check.metadata) && (
                          <ContentLimitNotice className="mb-1" />
                        )}
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-medium text-muted-foreground">Versión mejorada (editable)</p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs gap-1"
                            onClick={() => handleCopy(check.improved_text!)}
                          >
                            <Copy className="w-3 h-3" /> Copiar
                          </Button>
                        </div>
                        <div className="p-3 bg-green-50 border border-green-200 dark:bg-green-950/30 dark:border-green-900/60 rounded-md text-xs text-foreground whitespace-pre-wrap">
                          {check.improved_text}
                        </div>
                      </div>
                    )}

                    {/* Original text */}
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Texto original</p>
                      <div className="p-3 bg-muted/50 rounded-md text-xs text-muted-foreground whitespace-pre-wrap">
                        {check.original_text}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(check.created_at).toLocaleDateString("es-CL")}
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}
