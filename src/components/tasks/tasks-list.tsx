"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  CheckCircle,
  XCircle,
  Clock,
  BookOpen,
  Users,
  ClipboardList,
  Bell,
  ArrowRight,
} from "lucide-react";
import { updateTeacherTaskStatus } from "@/app/actions/tasks";
import { GenerateMessageFromTaskButton } from "@/components/tasks/generate-message-from-task-button";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

const TASK_TYPE_LABELS: Record<string, string> = {
  contact_guardian: "Contactar apoderado",
  review_absence: "Revisar ausencia",
  schedule_makeup: "Planificar recuperación",
  grade_submission: "Registrar nota",
  review_pending_feedback: "Revisar corrección",
  close_evaluation: "Cerrar evaluación",
  manual: "Tarea manual",
};

const PRIORITY_LABELS: Record<string, string> = {
  urgent: "Urgente",
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

const STATUS_LABELS: Record<string, string> = {
  open: "Abierta",
  in_progress: "En progreso",
  done: "Completada",
  dismissed: "Descartada",
};

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "bg-red-100 text-red-700 border-red-200",
  high: "bg-amber-100 text-amber-700 border-amber-200",
  medium: "bg-blue-100 text-blue-700 border-blue-200",
  low: "bg-gray-100 text-gray-600 border-gray-200",
};

const PRIORITY_DOT: Record<string, string> = {
  urgent: "bg-red-500",
  high: "bg-amber-500",
  medium: "bg-blue-400",
  low: "bg-gray-400",
};

const STATUS_COLORS: Record<string, string> = {
  open: "bg-red-50 text-red-600",
  in_progress: "bg-amber-50 text-amber-600",
  done: "bg-green-50 text-green-600",
  dismissed: "bg-gray-50 text-gray-500",
};

export type TaskRow = {
  id: string;
  task_type: string;
  priority: string;
  status: string;
  title: string;
  description: string | null;
  recommended_next_step: string | null;
  due_date: string | null;
  dedupe_key: string;
  completed_at: string | null;
  dismissed_at: string | null;
  created_at: string;
  updated_at: string;
  alert_id: string | null;
  course_id: string | null;
  student_id: string | null;
  evaluation_id: string | null;
  courses: { id: string; name: string } | null;
  students: { id: string; first_name: string; last_name: string | null } | null;
  evaluations: { id: string; title: string } | null;
  alerts: { id: string; title: string; alert_type: string; severity: string } | null;
};

interface TasksListProps {
  tasks: TaskRow[];
  compact?: boolean;
}

export function TasksList({ tasks, compact = false }: TasksListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);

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

  async function handleStatus(taskId: string, status: string) {
    if (!requireAuth()) return;
    setLoadingId(taskId);
    try {
      await updateTeacherTaskStatus(taskId, status);
      toast.success(`Tarea marcada como ${STATUS_LABELS[status] ?? status}`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al actualizar tarea");
    } finally {
      setLoadingId(null);
    }
  }

  if (tasks.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        No hay tareas que mostrar.
      </div>
    );
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="gestionar pendientes" />
    <div className="space-y-3">
      {tasks.map((task) => {
        const course = task.courses as { id: string; name: string } | null;
        const student = task.students as {
          id: string;
          first_name: string;
          last_name: string | null;
        } | null;
        const evaluation = task.evaluations as { id: string; title: string } | null;
        const alert = task.alerts as {
          id: string;
          title: string;
          alert_type: string;
          severity: string;
        } | null;

        const studentName = student
          ? `${student.first_name}${student.last_name ? ` ${student.last_name}` : ""}`
          : null;

        const isActive = task.status === "open" || task.status === "in_progress";

        return (
          <div
            key={task.id}
            className={`border rounded-lg p-4 ${PRIORITY_COLORS[task.priority] ?? ""}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-1.5 shrink-0">
                  <span
                    className={`inline-block w-2.5 h-2.5 rounded-full ${
                      PRIORITY_DOT[task.priority] ?? "bg-gray-400"
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-semibold text-sm">{task.title}</span>
                    <span className="text-xs px-1.5 py-0 border rounded font-medium bg-background">
                      {TASK_TYPE_LABELS[task.task_type] ?? task.task_type}
                    </span>
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                        PRIORITY_COLORS[task.priority] ?? ""
                      }`}
                    >
                      {PRIORITY_LABELS[task.priority] ?? task.priority}
                    </span>
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                        STATUS_COLORS[task.status] ?? ""
                      }`}
                    >
                      {STATUS_LABELS[task.status] ?? task.status}
                    </span>
                  </div>

                  {!compact && task.description && (
                    <p className="text-xs text-muted-foreground mb-1">{task.description}</p>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground mb-2">
                    {course && (
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {course.name}
                      </span>
                    )}
                    {studentName && (
                      <span className="flex items-center gap-1">
                        <BookOpen className="w-3 h-3" />
                        {studentName}
                      </span>
                    )}
                    {evaluation && (
                      <span className="flex items-center gap-1">
                        <ClipboardList className="w-3 h-3" />
                        {evaluation.title}
                      </span>
                    )}
                    {alert && (
                      <span className="flex items-center gap-1">
                        <Bell className="w-3 h-3" />
                        {alert.title}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(task.created_at).toLocaleDateString("es-CL")}
                    </span>
                    {task.due_date && (
                      <span className="flex items-center gap-1 font-medium">
                        <ArrowRight className="w-3 h-3" />
                        Vence:{" "}
                        {new Date(task.due_date + "T00:00:00").toLocaleDateString("es-CL")}
                      </span>
                    )}
                  </div>

                  {!compact && task.recommended_next_step && (
                    <p className="text-xs text-muted-foreground italic">
                      Siguiente paso: {task.recommended_next_step}
                    </p>
                  )}

                  {!compact && task.student_id && isActive && (
                    <div className="mt-2">
                      <GenerateMessageFromTaskButton taskId={task.id} />
                    </div>
                  )}
                </div>
              </div>

              {isActive && (
                <div className="flex flex-col gap-1.5 shrink-0">
                  {task.status === "open" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs gap-1"
                      disabled={loadingId === task.id}
                      onClick={() => handleStatus(task.id, "in_progress")}
                    >
                      <ArrowRight className="w-3 h-3" />
                      En progreso
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs gap-1 text-green-700 border-green-300 hover:bg-green-50"
                    disabled={loadingId === task.id}
                    onClick={() => handleStatus(task.id, "done")}
                  >
                    <CheckCircle className="w-3 h-3" />
                    Completar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                    disabled={loadingId === task.id}
                    onClick={() => handleStatus(task.id, "dismissed")}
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
