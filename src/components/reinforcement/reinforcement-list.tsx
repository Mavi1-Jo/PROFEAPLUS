"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Archive, Trash2, Target, Sparkles, Clock, CheckCircle, FileText, BookOpenCheck, Library, PlayCircle, Radar } from "lucide-react";
import Link from "next/link";
import {
  updateReinforcementSuggestionStatus,
  updateReinforcementTeacherNotes,
  deleteReinforcementSuggestion,
} from "@/app/actions/reinforcement";
import type { ReinforcementSuggestion } from "@/app/actions/reinforcement";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { QualityCheckInlineButton } from "@/components/quality-checks/quality-check-inline-button";
import { hasStorageLimitNotice } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  reviewed: "Revisado",
  applied: "Aplicado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-amber-100 text-amber-700",
  reviewed: "bg-blue-100 text-blue-700",
  applied: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-500",
};

interface ReinforcementListProps {
  suggestions: ReinforcementSuggestion[];
}

export function ReinforcementList({ suggestions }: ReinforcementListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesValue, setNotesValue] = useState("");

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

  async function handleStatusChange(id: string, status: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await updateReinforcementSuggestionStatus(id, status);
      toast.success(`Estado actualizado a "${STATUS_LABELS[status] ?? status}"`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al actualizar estado");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleSaveNotes(id: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await updateReinforcementTeacherNotes(id, notesValue);
      toast.success("Notas guardadas");
      setEditingNotesId(null);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al guardar notas");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!requireAuth()) return;
    if (!confirm(`¿Eliminar la sugerencia "${title}"?`)) return;
    setLoadingId(id);
    try {
      await deleteReinforcementSuggestion(id);
      toast.success("Sugerencia eliminada");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingId(null);
    }
  }

  if (suggestions.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <Target className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <p className="text-sm font-medium text-foreground">Aún no hay planes de reforzamiento</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Genera un plan con IA a partir de las alertas y notas de tu curso, o créalo manualmente.
          El resultado es un borrador que puedes revisar y ajustar antes de aplicarlo.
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
        featureName="gestionar sugerencias de reforzamiento"
      />
      <div className="space-y-3">
        {suggestions.map((s) => {
          const expanded = expandedId === s.id;
          const course = s.courses as { name: string } | null;
          const student = s.students as { first_name: string; last_name: string | null } | null;
          const actions = Array.isArray(s.suggested_actions) ? s.suggested_actions as Array<{ action: string; description: string }> : [];

          return (
            <div key={s.id} className="border rounded-lg p-4 bg-card space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <Target className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug">{s.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{s.summary}</p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  {s.status !== "archived" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                      disabled={loadingId === s.id}
                      onClick={() => handleStatusChange(s.id, "archived")}
                      title="Archivar"
                    >
                      <Archive className="w-3 h-3" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-red-500 hover:text-red-600 hover:bg-red-50"
                    disabled={loadingId === s.id}
                    onClick={() => handleDelete(s.id, s.title)}
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={`px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[s.status] ?? "bg-gray-100 text-gray-600"}`}>
                  {STATUS_LABELS[s.status] ?? s.status}
                </span>
                {s.source_type === "ai" && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> IA
                  </span>
                )}
                {s.source_type === "deterministic" && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium flex items-center gap-1">
                    <Radar className="w-3 h-3" /> Regla automática
                  </span>
                )}
                {s.source_type === "manual" && (
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-medium flex items-center gap-1">
                    Manual
                  </span>
                )}
                {s.subject && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{s.subject}</span>
                )}
                {s.level && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{s.level}</span>
                )}
                {s.learning_objective && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{s.learning_objective}</span>
                )}
              </div>

              {/* Status actions + quality check */}
              <div className="flex flex-wrap gap-2">
                {s.status === "draft" && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={loadingId === s.id}
                      onClick={() => handleStatusChange(s.id, "reviewed")}
                    >
                      <CheckCircle className="w-3 h-3" /> Marcar revisado
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      disabled={loadingId === s.id}
                      onClick={() => handleStatusChange(s.id, "applied")}
                    >
                      <CheckCircle className="w-3 h-3 text-green-600" /> Marcar aplicado
                    </Button>
                  </>
                )}
                <QualityCheckInlineButton sourceType="reinforcement" sourceId={s.id} label="Revisar calidad" />
              </div>
              {s.status === "reviewed" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  disabled={loadingId === s.id}
                  onClick={() => handleStatusChange(s.id, "applied")}
                >
                  <CheckCircle className="w-3 h-3 text-green-600" /> Marcar aplicado
                </Button>
              )}

              {/* Expand / collapse */}
              {(s.ai_narrative || actions.length > 0 || s.source_type === "deterministic") && (
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : s.id)}
                    className="text-xs text-primary underline"
                  >
                    {expanded ? "Ocultar detalle" : "Ver acciones sugeridas"}
                  </button>
                  {expanded && (
                    <div className="mt-2 space-y-2">
                      {s.source_type === "deterministic" && s.evidence_json && Object.keys(s.evidence_json).length > 0 && (
                        <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-md text-xs space-y-1 dark:border-blue-900/60 dark:bg-blue-950/30">
                          <p className="font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1 mb-1">
                            <Radar className="w-3 h-3" /> Evidencia detectada
                          </p>
                          {(s.evidence_json as Record<string, unknown>).grade_numeric != null && (
                            <p className="text-muted-foreground">Nota registrada: <span className="font-medium text-foreground">{String((s.evidence_json as Record<string, unknown>).grade_numeric)}</span></p>
                          )}
                          {(s.evidence_json as Record<string, unknown>).average_grade != null && (
                            <p className="text-muted-foreground">Promedio del curso: <span className="font-medium text-foreground">{String((s.evidence_json as Record<string, unknown>).average_grade)}</span></p>
                          )}
                          {(s.evidence_json as Record<string, unknown>).below_threshold_pct != null && (
                            <p className="text-muted-foreground">Porcentaje bajo 4.0: <span className="font-medium text-foreground">{Math.round(Number((s.evidence_json as Record<string, unknown>).below_threshold_pct) * 100)}%</span></p>
                          )}
                          {!!(s.evidence_json as Record<string, unknown>).evaluation_title && (
                            <p className="text-muted-foreground">Evaluación: <span className="font-medium text-foreground">{String((s.evidence_json as Record<string, unknown>).evaluation_title)}</span></p>
                          )}
                          {!!(s.evidence_json as Record<string, unknown>).rule && (
                            <p className="text-muted-foreground">Regla aplicada: <span className="font-medium text-foreground">{String((s.evidence_json as Record<string, unknown>).rule).replace(/_/g, " ")}</span></p>
                          )}
                        </div>
                      )}
                      {s.ai_narrative && (
                        <div className="space-y-2">
                          {hasStorageLimitNotice(s.metadata) && (
                            <ContentLimitNotice />
                          )}
                          <div className="p-3 bg-muted/50 rounded-md text-xs text-muted-foreground whitespace-pre-wrap">
                            {s.ai_narrative}
                          </div>
                        </div>
                      )}
                      {actions.length > 0 && (
                        <ul className="space-y-1">
                          {actions.map((a, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs">
                              <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 font-semibold text-[10px]">
                                {i + 1}
                              </span>
                              <div>
                                <span className="font-medium">{a.action}</span>
                                {a.description && (
                                  <span className="text-muted-foreground"> — {a.description}</span>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Teacher notes */}
              {editingNotesId === s.id ? (
                <div className="space-y-2">
                  <textarea
                    value={notesValue}
                    onChange={(e) => setNotesValue(e.target.value)}
                    rows={2}
                    placeholder="Notas del docente..."
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={loadingId === s.id}
                      onClick={() => handleSaveNotes(s.id)}
                    >
                      Guardar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setEditingNotesId(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!requireAuth()) return;
                    setEditingNotesId(s.id);
                    setNotesValue(s.teacher_notes ?? "");
                  }}
                  className="text-xs text-muted-foreground underline flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  {s.teacher_notes ? "Ver/editar notas" : "Agregar notas"}
                </button>
              )}
              {s.teacher_notes && editingNotesId !== s.id && (
                <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">{s.teacher_notes}</p>
              )}

              {/* Recommended items counts */}
              {(s.recommended_question_ids?.length > 0 || s.recommended_resource_ids?.length > 0) && (
                <div className="flex gap-3 text-xs text-muted-foreground">
                  {s.recommended_question_ids?.length > 0 && (
                    <span className="flex items-center gap-1">
                      <BookOpenCheck className="w-3 h-3 text-primary/60" />
                      {s.recommended_question_ids.length} pregunta{s.recommended_question_ids.length !== 1 ? "s" : ""} recomendada{s.recommended_question_ids.length !== 1 ? "s" : ""}
                    </span>
                  )}
                  {s.recommended_resource_ids?.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Library className="w-3 h-3 text-primary/60" />
                      {s.recommended_resource_ids.length} recurso{s.recommended_resource_ids.length !== 1 ? "s" : ""} recomendado{s.recommended_resource_ids.length !== 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              )}

              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(s.created_at).toLocaleDateString("es-CL")}
                {course && <> · {course.name}</>}
                {student && <> · {student.first_name} {student.last_name ?? ""}</>}
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}
