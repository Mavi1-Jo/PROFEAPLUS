import { getCourses } from "@/app/actions/courses";
import { getEvaluations } from "@/app/actions/evaluations";
import { getTestPrepDocument } from "@/app/actions/test-prep";
import { createClient } from "@/lib/supabase/server";
import { EvaluationForm } from "@/components/evaluations/evaluation-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertCircle,
  CheckCircle,
  ClipboardList,
  Clock,
  Info,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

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

export default async function EvaluacionesPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const testPrepId = typeof searchParams?.testPrepId === "string" ? searchParams.testPrepId : undefined;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const courses = user ? await getCourses() : [];
  const evaluations = user ? await getEvaluations() : [];

  let initialContext;
  if (testPrepId && user) {
    const tpResult = await getTestPrepDocument(testPrepId);
    if (tpResult.ok) {
      initialContext = {
        testPrepId,
        title: tpResult.data.title,
        subject: tpResult.data.subject,
        courseId: tpResult.data.course_id ?? "",
        objectiveText: tpResult.data.objective_text ?? "",
      };
    }
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <ClipboardList className="w-8 h-8" /> Crear evaluaciones
        </h1>
        <p className="text-muted-foreground mt-2">
          Crea evaluaciones y revisa las existentes para gestionar la nómina, entregas y notas.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Explora el gestor de evaluaciones.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para crear evaluaciones reales con libro de notas integrado.
          </p>
        </div>
      )}

      {courses.length === 0 && user ? (
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30">
          <CardContent className="pt-6 text-center space-y-3">
            <ClipboardList className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-semibold text-foreground">
              Primero crea un curso
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Necesitas al menos un curso con alumnos para crear evaluaciones
              grupales.
            </p>
            <Link
              href="/app/cursos"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
            >
              Ir a Cursos y Alumnos →
            </Link>
          </CardContent>
        </Card>
      ) : (
        <EvaluationForm courses={courses} initialContext={initialContext} />
      )}

      {evaluations.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
            <Clock className="w-5 h-5" /> Evaluaciones Creadas
          </h2>
          <div className="grid gap-4">
            {evaluations.map((ev) => (
              <Link key={ev.id} href={`/app/evaluaciones/${ev.id}`}>
                <Card className="hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <CardTitle className="text-sm font-semibold">
                          {ev.title}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ev.courses?.name}
                          {ev.subject ? ` • ${ev.subject}` : ""}
                          {ev.assessment_number
                            ? ` • N° ${ev.assessment_number}`
                            : ""}
                          {" • "}
                          {TYPE_LABELS[ev.assessment_type] ?? ev.assessment_type}
                        </p>
                        {ev.objective_text && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                            Objetivo: {ev.objective_text}
                          </p>
                        )}
                        {ev.oa_codes.length > 0 && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Objetivos de aprendizaje: {ev.oa_codes.join(", ")}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
                          STATUS_COLORS[ev.status] ??
                          "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {STATUS_LABELS[ev.status] ?? ev.status}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {ev.counts.total} alumnos
                      </span>
                      <span className="flex items-center gap-1 text-green-600">
                        <CheckCircle className="w-3.5 h-3.5" />
                        {ev.counts.present} presentes
                      </span>
                      <span className="flex items-center gap-1 text-red-500">
                        <XCircle className="w-3.5 h-3.5" />
                        {ev.counts.absent} ausentes
                      </span>
                      <span className="flex items-center gap-1 text-amber-600">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {ev.counts.pending} pendientes
                      </span>
                      {ev.scheduled_date && (
                        <span className="ml-auto">
                          {new Date(
                            ev.scheduled_date + "T00:00:00"
                          ).toLocaleDateString("es-CL", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
