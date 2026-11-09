"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, AlertCircle, Info, Clock, Layers, ListTodo, MessageCircle } from "lucide-react";
import { updateAlertStatus } from "@/app/actions/alerts";
import { createTaskFromAlert } from "@/app/actions/tasks";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

const ALERT_TYPE_LABELS: Record<string, string> = {
  student_absent: "Alumno ausente",
  missing_submission: "Entrega faltante",
  pending_grade: "Nota pendiente",
  pending_review: "En revisión",
  evaluation_incomplete: "Evaluación incompleta",
  multi_factor_risk: "Acompañamiento multi-factor",
};

const STATUS_LABELS: Record<string, string> = {
  open: "Abierta",
  in_progress: "En progreso",
  resolved: "Resuelta",
  dismissed: "Descartada",
};

const SEVERITY_COLORS: Record<string, string> = {
  critical: "bg-red-100 text-red-700 border-red-200",
  warning: "bg-amber-100 text-amber-700 border-amber-200",
  info: "bg-blue-100 text-blue-700 border-blue-200",
};

const STATUS_COLORS: Record<string, string> = {
  open: "bg-red-50 text-red-600",
  in_progress: "bg-amber-50 text-amber-600",
  resolved: "bg-green-50 text-green-600",
  dismissed: "bg-gray-50 text-gray-500",
};

export type AlertRow = {
  id: string;
  alert_type: string;
  severity: string;
  status: string;
  title: string;
  description: string | null;
  recommended_action: string | null;
  resolved_at: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
  courses: { id: string; name: string } | null;
  students: { id: string; first_name: string; last_name: string | null } | null;
  evaluations: { id: string; title: string } | null;
};

function SeverityIcon({ severity }: { severity: string }) {
  if (severity === "critical") return <AlertCircle className="w-4 h-4 text-red-500" />;
  if (severity === "warning") return <AlertCircle className="w-4 h-4 text-amber-500" />;
  return <Info className="w-4 h-4 text-blue-500" />;
}

interface AlertsListProps {
  alerts: AlertRow[];
}

export function AlertsList({ alerts }: AlertsListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [creatingTaskId, setCreatingTaskId] = useState<string | null>(null);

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

  async function handleCreateTask(alertId: string) {
    if (!requireAuth()) return;
    setCreatingTaskId(alertId);
    try {
      const result = await createTaskFromAlert(alertId);
      if (result.isExisting) {
        toast.info("Ya existe una tarea pendiente para esta alerta en Tareas pendientes.");
      } else {
        toast.success("Tarea de acompañamiento creada en Tareas pendientes.");
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al crear tarea pendiente");
    } finally {
      setCreatingTaskId(null);
    }
  }

  async function handleStatus(alertId: string, status: string) {
    if (!requireAuth()) return;
    setLoadingId(alertId);
    try {
      await updateAlertStatus(alertId, status);
      toast.success(`Alerta marcada como ${STATUS_LABELS[status] ?? status}`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al actualizar alerta");
    } finally {
      setLoadingId(null);
    }
  }

  if (alerts.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        No hay alertas que mostrar.
      </div>
    );
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="gestionar alertas" />
    <div className="space-y-3">
      {alerts.map((alert) => {
        const course = alert.courses as { id: string; name: string } | null;
        const student = alert.students as { id: string; first_name: string; last_name: string | null } | null;
        const evaluation = alert.evaluations as { id: string; title: string } | null;
        const studentName = student
          ? `${student.first_name}${student.last_name ? ` ${student.last_name}` : ""}`
          : null;

        const metadata = alert.metadata as {
          attentionLabel?: string;
          factors?: Array<{ source: string; label: string; detail: string; score: number }>;
          compositeScore?: number;
          isMultiFactor?: boolean;
        } | null | undefined;

        return (
          <div
            key={alert.id}
            data-testid={`alert-card-${alert.id}`}
            className={`border rounded-lg p-4 ${SEVERITY_COLORS[alert.severity] ?? ""}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="mt-0.5 shrink-0">
                  <SeverityIcon severity={alert.severity} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-semibold text-sm">{alert.title}</span>
                    <span className="text-xs px-1.5 py-0 border rounded font-medium bg-background">
                      {ALERT_TYPE_LABELS[alert.alert_type] ?? alert.alert_type}
                    </span>
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                        STATUS_COLORS[alert.status] ?? ""
                      }`}
                    >
                      {STATUS_LABELS[alert.status] ?? alert.status}
                    </span>
                    {metadata?.attentionLabel && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                          alert.severity === "critical"
                            ? "bg-red-200 text-red-800"
                            : alert.severity === "warning"
                            ? "bg-amber-200 text-amber-800"
                            : "bg-blue-200 text-blue-800"
                        }`}
                      >
                        Nivel: {metadata.attentionLabel}
                      </span>
                    )}
                  </div>

                  {alert.description && (
                    <p className="text-xs text-muted-foreground mb-1">{alert.description}</p>
                  )}

                  {/* Factores observables explicados para multi-factor */}
                  {metadata?.factors && metadata.factors.length > 0 && (
                    <div
                      data-testid={`alert-factors-${alert.id}`}
                      className="my-2 p-2.5 rounded-md bg-background/80 border border-border/80 text-xs space-y-1.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap font-semibold text-foreground">
                        <span className="flex items-center gap-1.5 text-primary">
                          <Layers className="w-3.5 h-3.5" />
                          Factores observables detectados ({metadata.factors.length}):
                        </span>
                      </div>
                      <ul className="space-y-1 text-muted-foreground pl-1">
                        {metadata.factors.map((f, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-primary font-bold">•</span>
                            <span>
                              <strong className="text-foreground">{f.label}:</strong> {f.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground mb-2">
                    {course && <span>Curso: {course.name}</span>}
                    {studentName && <span>Alumno: {studentName}</span>}
                    {evaluation && <span>Evaluación: {evaluation.title}</span>}
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(alert.created_at).toLocaleDateString("es-CL")}
                    </span>
                  </div>

                  {alert.recommended_action && (
                    <p className="text-xs text-muted-foreground italic">
                      Acción sugerida: {alert.recommended_action}
                    </p>
                  )}

                  {/* Acciones docente: WhatsApp / Pendientes */}
                  {alert.status !== "resolved" && alert.status !== "dismissed" && (
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {student && (
                        <Link
                          href={`/app/comunicaciones?course_id=${course?.id ?? ""}&student_id=${student.id}&motive=refuerzo`}
                          data-testid={`btn-communicate-${alert.id}`}
                          className="inline-flex items-center justify-center h-7 px-2 text-xs font-medium rounded-md border border-blue-300 text-blue-700 hover:bg-blue-50 gap-1 transition-colors"
                        >
                          <MessageCircle className="w-3 h-3" />
                          Preparar comunicación
                        </Link>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid={`btn-create-task-${alert.id}`}
                        className="h-7 px-2 text-xs gap-1 text-foreground"
                        disabled={creatingTaskId === alert.id}
                        onClick={() => handleCreateTask(alert.id)}
                      >
                        <ListTodo className="w-3 h-3 text-primary" />
                        {creatingTaskId === alert.id ? "Creando..." : "Crear pendiente"}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {alert.status !== "resolved" && alert.status !== "dismissed" && (
                <div className="flex gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid={`btn-resolve-${alert.id}`}
                    className="h-7 px-2 text-xs gap-1"
                    disabled={loadingId === alert.id}
                    onClick={() => handleStatus(alert.id, "resolved")}
                  >
                    <CheckCircle className="w-3 h-3" />
                    Resolver
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid={`btn-dismiss-${alert.id}`}
                    className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                    disabled={loadingId === alert.id}
                    onClick={() => handleStatus(alert.id, "dismissed")}
                  >
                    <XCircle className="w-3 h-3" />
                    Descartar
                  </Button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}
