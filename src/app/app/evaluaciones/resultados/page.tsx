import { createClient } from "@/lib/supabase/server";
import { getEvaluationResultsOverview } from "@/app/actions/gradebook";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertCircle,
  BarChart2,
  BookOpen,
  CheckCircle,
  ClipboardCheck,
  Info,
  Users,
  XCircle,
} from "lucide-react";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { SigeExportButton } from "@/components/evaluaciones/sige-export-button";
import Link from "next/link";

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  scheduled: "Programada",
  in_progress: "En Progreso",
  grading: "Corrigiendo",
  incomplete: "Incompleta",
  closed: "Cerrada",
  archived: "Archivada",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  scheduled: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  in_progress: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  grading: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
  incomplete: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  closed: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  archived: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-500",
};

const TYPE_LABELS: Record<string, string> = {
  test: "Prueba",
  work: "Trabajo",
  oral: "Evaluación Oral",
  project: "Proyecto",
  quiz: "Quiz",
  other: "Otro",
};

function getProgressColor(graded: number, total: number, pending: number): string {
  if (total === 0) return "text-muted-foreground";
  if (pending === 0) return "text-green-600 dark:text-green-400";
  if (pending / total > 0.5) return "text-red-500 dark:text-red-400";
  return "text-amber-600 dark:text-amber-400";
}

export default async function ResultadosPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const evaluations = user ? await getEvaluationResultsOverview() : [];

  const totalEvals = evaluations.length;
  const totalPendingGrading = evaluations.reduce((s, e) => s + e.pending_grading_count, 0);
  const totalPendingSubmission = evaluations.reduce((s, e) => s + e.pending_submission_count, 0);
  const totalAbsent = evaluations.reduce((s, e) => s + e.absent_students, 0);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <BarChart2 className="w-8 h-8" /> Notas y resultados
        </h1>
        <p className="text-muted-foreground mt-2">
          Revisa el avance de corrección, entregas pendientes y resultados de tus evaluaciones.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí verás el resumen de correcciones y notas por evaluación.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para gestionar evaluaciones reales.
          </p>
        </div>
      )}

      {user && evaluations.length === 0 && (
        <div className="bg-card p-12 text-center rounded-lg border shadow-sm flex flex-col items-center">
          <ClipboardCheck className="w-12 h-12 text-muted-foreground/40 mb-4" />
          <h3 className="text-lg font-medium text-foreground">
            Aún no tienes evaluaciones con resultados
          </h3>
          <p className="text-muted-foreground mt-1 max-w-sm">
            Crea una evaluación para comenzar a registrar entregas, asistencia y notas.
          </p>
          <Link
            href="/app/evaluaciones"
            className="mt-4 inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline"
          >
            <BookOpen className="w-4 h-4" /> Crear evaluación
          </Link>
        </div>
      )}

      {user && evaluations.length > 0 && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-5 pb-4">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Evaluaciones
                </p>
                <p className="text-3xl font-bold text-foreground mt-1">{totalEvals}</p>
              </CardContent>
            </Card>
            <Card className={totalPendingGrading > 0 ? "border-amber-200 bg-amber-50/30 dark:bg-amber-950/20" : ""}>
              <CardContent className="pt-5 pb-4">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Por corregir
                </p>
                <p className={`text-3xl font-bold mt-1 ${totalPendingGrading > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>
                  {totalPendingGrading}
                </p>
              </CardContent>
            </Card>
            <Card className={totalPendingSubmission > 0 ? "border-blue-200 bg-blue-50/30 dark:bg-blue-950/20" : ""}>
              <CardContent className="pt-5 pb-4">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Entregas pendientes
                </p>
                <p className={`text-3xl font-bold mt-1 ${totalPendingSubmission > 0 ? "text-blue-600 dark:text-blue-400" : "text-foreground"}`}>
                  {totalPendingSubmission}
                </p>
              </CardContent>
            </Card>
            <Card className={totalAbsent > 0 ? "border-red-200 bg-red-50/30 dark:bg-red-950/20" : ""}>
              <CardContent className="pt-5 pb-4">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Ausencias
                </p>
                <p className={`text-3xl font-bold mt-1 ${totalAbsent > 0 ? "text-red-500 dark:text-red-400" : "text-foreground"}`}>
                  {totalAbsent}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Evaluation list */}
          <div className="space-y-3">
            {evaluations.map((ev) => {
              const progressColor = getProgressColor(
                ev.graded_count,
                ev.total_students,
                ev.pending_grading_count
              );
              const allDone = ev.total_students > 0 && ev.pending_grading_count === 0;

              return (
                <Card
                  key={ev.id}
                  className={`transition-all hover:shadow-sm ${
                    allDone
                      ? "border-green-200 dark:border-green-900"
                      : ev.pending_grading_count > 0 && ev.total_students > 0 && ev.pending_grading_count / ev.total_students > 0.5
                      ? "border-amber-200 dark:border-amber-900"
                      : ""
                  }`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-sm font-semibold truncate">
                          {ev.title}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ev.course_name ?? "Sin curso"}
                          {ev.type ? ` • ${TYPE_LABELS[ev.type] ?? ev.type}` : ""}
                          {ev.created_at && (
                            <>
                              {" • "}
                              {new Date(ev.created_at).toLocaleDateString("es-CL", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {ev.average_grade != null && (
                          <span className="text-xs bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-2 py-0.5 rounded-full font-semibold">
                            Prom. {ev.average_grade}
                          </span>
                        )}
                        {ev.status && (
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              STATUS_COLORS[ev.status] ?? "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {STATUS_LABELS[ev.status] ?? ev.status}
                          </span>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-4 text-xs flex-wrap">
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Users className="w-3.5 h-3.5" />
                          {ev.total_students} alumnos
                        </span>
                        <span className={`flex items-center gap-1 font-medium ${progressColor}`}>
                          <CheckCircle className="w-3.5 h-3.5" />
                          {ev.graded_count}/{ev.total_students} corregidos
                        </span>
                        {ev.pending_submission_count > 0 && (
                          <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {ev.pending_submission_count} entrega{ev.pending_submission_count !== 1 ? "s" : ""} pendiente{ev.pending_submission_count !== 1 ? "s" : ""}
                          </span>
                        )}
                        {ev.absent_students > 0 && (
                          <span className="flex items-center gap-1 text-red-500 dark:text-red-400">
                            <XCircle className="w-3.5 h-3.5" />
                            {ev.absent_students} ausente{ev.absent_students !== 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <SigeExportButton
                          evaluationId={ev.id}
                          evaluationTitle={ev.title}
                        />
                        <Link
                          href={`/app/evaluaciones/${ev.id}`}
                          className="text-xs text-primary hover:underline font-medium"
                        >
                          Ver gradebook →
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
