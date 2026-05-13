import { getTeacherTasks, getTaskSummary } from "@/app/actions/tasks";
import { TasksList } from "@/components/tasks/tasks-list";
import type { TaskRow } from "@/components/tasks/tasks-list";
import { RunTaskEngineButton } from "@/components/tasks/run-task-engine-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CheckCircle, ListTodo, Clock, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function PendientesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const emptySummary = { open: 0, inProgress: 0, urgent: 0, high: 0, byType: {} };

  const [allTasks, summary] = user
    ? await Promise.all([
        getTeacherTasks().catch(() => []),
        getTaskSummary().catch(() => emptySummary),
      ])
    : [[], emptySummary];

  const rows = allTasks as unknown as TaskRow[];
  const activeTasks = rows.filter((t) => t.status === "open" || t.status === "in_progress");
  const doneTasks = rows.filter((t) => t.status === "done" || t.status === "dismissed");

  const TASK_TYPE_LABELS: Record<string, string> = {
    contact_guardian: "Contactar apoderado",
    review_absence: "Revisar ausencia",
    schedule_makeup: "Planificar recuperación",
    grade_submission: "Registrar nota",
    review_pending_feedback: "Revisar corrección",
    close_evaluation: "Cerrar evaluación",
    manual: "Tarea manual",
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <ListTodo className="w-8 h-8" />
          Tareas pendientes
        </h1>
        <RunTaskEngineButton label="Generar pendientes desde alertas" />
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí verás las tareas generadas automáticamente desde alertas.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para gestionar tus pendientes docentes con IA.
          </p>
        </div>
      )}

      {/* Resumen */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <ListTodo className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
            <p className="text-2xl font-bold">{summary.open}</p>
            <p className="text-xs text-muted-foreground">Abiertas</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <Clock className="w-5 h-5 mx-auto text-amber-500 mb-1" />
            <p className="text-2xl font-bold text-amber-600">{summary.inProgress}</p>
            <p className="text-xs text-muted-foreground">En progreso</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <AlertCircle className="w-5 h-5 mx-auto text-red-500 mb-1" />
            <p className="text-2xl font-bold text-red-600">{summary.urgent}</p>
            <p className="text-xs text-muted-foreground">Urgentes</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <AlertCircle className="w-5 h-5 mx-auto text-amber-500 mb-1" />
            <p className="text-2xl font-bold text-amber-600">{summary.high}</p>
            <p className="text-xs text-muted-foreground">Alta prioridad</p>
          </CardContent>
        </Card>
      </div>

      {/* Por tipo */}
      {Object.keys(summary.byType).length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Por tipo (activas)</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-2">
              {Object.entries(summary.byType).map(([type, count]) => (
                <span key={type} className="text-xs px-2 py-1 bg-muted rounded-md font-medium">
                  {TASK_TYPE_LABELS[type] ?? type}: {count}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tareas activas */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Tareas pendientes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <TasksList tasks={activeTasks} />
        </CardContent>
      </Card>

      {/* Historial */}
      {doneTasks.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-muted-foreground flex items-center gap-2">
              <CheckCircle className="w-4 h-4" />
              Historial (completadas y descartadas)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <TasksList tasks={doneTasks} compact />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
