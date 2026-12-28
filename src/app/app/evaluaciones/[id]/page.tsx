import { getEvaluationDetail, syncEvaluationRoster } from "@/app/actions/evaluations";
import { getEvaluationGradebook } from "@/app/actions/gradebook";
import { EvaluationRoster } from "@/components/evaluations/evaluation-roster";
import { GradebookPanel } from "@/components/evaluations/gradebook-panel";
import type { GradebookRow } from "@/components/evaluations/gradebook-panel";
import { RunAlertEngineButton } from "@/components/evaluations/run-alert-engine-button";
import { RunTaskEngineButton } from "@/components/tasks/run-task-engine-button";
import { Button } from "@/components/ui/button";
import { BulkGradeImportModal } from "@/components/evaluations/bulk-grade-import-modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle,
  ClipboardList,
  RefreshCw,
  Users,
  XCircle,
} from "lucide-react";
import { notFound } from "next/navigation";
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
  draft: "bg-gray-100 text-gray-600",
  scheduled: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  grading: "bg-purple-100 text-purple-700",
  incomplete: "bg-red-100 text-red-700",
  closed: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-500",
};

const TYPE_LABELS: Record<string, string> = {
  test: "Prueba",
  work: "Trabajo",
  oral: "Evaluación Oral",
  project: "Proyecto",
  quiz: "Quiz",
  other: "Otro",
};

export default async function EvaluationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let evaluation: Awaited<ReturnType<typeof getEvaluationDetail>>;
  try {
    evaluation = await getEvaluationDetail(id);
  } catch {
    notFound();
  }

  if (!evaluation) notFound();

  const gradebook = await getEvaluationGradebook(id).catch(() => null);

  const course = evaluation.courses as { id: string; name: string; level: string | null } | null;
  const rawRoster = (evaluation.evaluation_students ?? []) as Array<{
    id: string;
    student_id: string;
    attendance_status: string;
    submission_status: string;
    grading_status: string;
    makeup_date: string | null;
    students: { id: string; first_name: string; last_name: string | null } | null;
  }>;

  const total = rawRoster.length;
  const present = rawRoster.filter((r) => r.attendance_status === "present").length;
  const absent = rawRoster.filter((r) => r.attendance_status === "absent").length;
  const pending = rawRoster.filter(
    (r) => r.attendance_status === "expected" && r.submission_status === "pending"
  ).length;

  const evalStatus = evaluation.status as string;
  const evalTitle = evaluation.title as string;
  const evalSubject = evaluation.subject as string | null;
  const evalNumber = evaluation.assessment_number as string | null;
  const evalType = evaluation.assessment_type as string;
  const evalDate = evaluation.scheduled_date as string | null;
  const courseId = evaluation.course_id as string;
  const testPrepId = (evaluation.source_test_prep_id as string | null | undefined) ?? null;
  const evalObjective = (evaluation.objective_text as string | null) ?? "";
  const evalOaCodes = (Array.isArray(evaluation.oa_codes) ? (evaluation.oa_codes as unknown[]) : []).filter(
    (c): c is string => typeof c === "string",
  );

  async function handleSync() {
    "use server";
    await syncEvaluationRoster(id);
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          href="/app/evaluaciones"
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ClipboardList className="w-6 h-6" />
          {evalTitle}
        </h1>
        <span
          className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            STATUS_COLORS[evalStatus] ?? "bg-gray-100 text-gray-600"
          }`}
        >
          {STATUS_LABELS[evalStatus] ?? evalStatus}
        </span>
      </div>

      {/* Metadata */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Curso
              </dt>
              <dd className="font-medium mt-0.5">{course?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Asignatura
              </dt>
              <dd className="font-medium mt-0.5">{evalSubject ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Tipo
              </dt>
              <dd className="font-medium mt-0.5">
                {TYPE_LABELS[evalType] ?? evalType}
                {evalNumber ? ` N° ${evalNumber}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Fecha
              </dt>
              <dd className="font-medium mt-0.5">
                {evalDate
                  ? new Date(evalDate + "T00:00:00").toLocaleDateString("es-CL", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : "Sin fecha"}
              </dd>
            </div>
          </dl>
          {evalObjective && (
            <p className="text-sm mt-4 whitespace-pre-wrap">
              <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Objetivo de aprendizaje{" "}
              </span>
              <span className="font-medium">{evalObjective}</span>
            </p>
          )}
          {evalOaCodes.length > 0 && (
            <p className="text-sm mt-4">
              <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Objetivos de aprendizaje (OA){" "}
              </span>
              <span className="font-medium">{evalOaCodes.join(", ")}</span>
            </p>
          )}
          {testPrepId && (
            <p className="text-sm mt-4">
              <Link href={`/app/preparacion-pruebas/${testPrepId}`} className="text-primary underline font-medium">
                Ver la preparación de origen
              </Link>
            </p>
          )}
        </CardContent>
      </Card>

      {/* Counts */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <Users className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
            <p className="text-2xl font-bold">{total}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <CheckCircle className="w-5 h-5 mx-auto text-green-500 mb-1" />
            <p className="text-2xl font-bold text-green-600">{present}</p>
            <p className="text-xs text-muted-foreground">Presentes</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <XCircle className="w-5 h-5 mx-auto text-red-500 mb-1" />
            <p className="text-2xl font-bold text-red-600">{absent}</p>
            <p className="text-xs text-muted-foreground">Ausentes</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <AlertCircle className="w-5 h-5 mx-auto text-amber-500 mb-1" />
            <p className="text-2xl font-bold text-amber-600">{pending}</p>
            <p className="text-xs text-muted-foreground">Pendientes</p>
          </CardContent>
        </Card>
      </div>

      {/* Roster */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base">Nómina de estudiantes</CardTitle>
          <div className="flex items-center gap-2">
            <BulkGradeImportModal
              evaluationId={id}
              evaluationTitle={evalTitle}
              courseName={course?.name}
            />
            <form action={handleSync}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sincronizar nómina
              </Button>
            </form>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <EvaluationRoster evaluationId={id} roster={rawRoster} />
        </CardContent>
      </Card>

      {/* Alertas y Pendientes */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base">Alertas y tareas pendientes</CardTitle>
          <div className="flex gap-2">
            <RunAlertEngineButton evaluationId={id} />
            <RunTaskEngineButton evaluationId={id} label="Generar pendientes" />
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-sm text-muted-foreground">
            Detecta ausencias, entregas faltantes, notas pendientes y correcciones en revisión.
            Genera tareas accionables en{" "}
            <a href="/app/pendientes" className="underline hover:text-foreground transition-colors">
              Pendientes
            </a>
            {" "}y alertas en{" "}
            <a href="/app/alertas" className="underline hover:text-foreground transition-colors">
              Alertas
            </a>
            .
          </p>
        </CardContent>
      </Card>

      {/* Gradebook */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="w-4 h-4" />
            Entregas y libro de notas
          </CardTitle>
          <BulkGradeImportModal
            evaluationId={id}
            evaluationTitle={evalTitle}
            courseName={course?.name}
          />
        </CardHeader>
        <CardContent className="pt-0">
          {gradebook ? (
            <GradebookPanel
              evaluationId={id}
              courseId={courseId}
              rows={gradebook.rows as unknown as GradebookRow[]}
              synced={gradebook.synced ?? false}
            />
          ) : (
            <p className="text-sm text-muted-foreground text-center py-6">
              No se pudo cargar el libro de notas.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
