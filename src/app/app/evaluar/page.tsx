import { getCourses } from "@/app/actions/courses";
import { getRubrics } from "@/app/actions/rubrics";
import { getAssessments } from "@/app/actions/assessments";
import { getEvaluations } from "@/app/actions/evaluations";
import { RubricBuilder } from "@/components/grading/rubric-builder";
import { AssessmentWizard } from "@/components/grading/assessment-wizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, CheckSquare, Clock, BookOpen, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { MissingDataNotice } from "@/components/shared/missing-data-notice";

// Extender límite de ejecución al máximo del plan Hobby de Vercel (60s)
export const maxDuration = 60;

export default async function EvaluarPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const courses = user ? await getCourses() : [];
  // Las rúbricas archivadas no se ofrecen para nuevas evaluaciones.
  const rubrics = (user ? await getRubrics() : []).filter((r) => r.status !== "archived");
  const assessments = user ? await getAssessments() : [];
  const evaluations = user ? await getEvaluations() : [];

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <CheckSquare className="w-8 h-8" /> Corregir
        </h1>
        <p className="text-muted-foreground mt-2">
          Crea rúbricas y evalúa respuestas de tus alumnos con sugerencias de IA. La nota final siempre la decides tú.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Explora la evaluación asistida con IA.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para evaluar trabajos reales y guardar rúbricas.
          </p>
        </div>
      )}

      {/* Rubric Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
          <BookOpen className="w-5 h-5" /> Rúbricas
        </h2>
        {rubrics.length > 0 && (
          <div className="grid md:grid-cols-2 gap-3">
            {rubrics.map((r) => (
              <Card key={r.id} className="hover:shadow-sm transition-shadow">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">{r.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    {(r.criteria_json as { name: string }[]).length} criterios •{" "}
                    {(r.criteria_json as { maxPoints: number }[]).reduce((s, c) => s + c.maxPoints, 0)} pts máx
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        <RubricBuilder />
      </div>

      <hr />

      {/* Assessment Wizard */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
          <CheckCircle className="w-5 h-5" /> Evaluar
        </h2>
        {user && courses.length === 0 && (
          <MissingDataNotice
            title="Primero crea un curso"
            description="Para corregir necesitas al menos un curso con alumnos."
          />
        )}
        <AssessmentWizard courses={courses} rubrics={rubrics} evaluations={evaluations} />
      </div>

      {/* Assessment History */}
      {assessments.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
            <Clock className="w-5 h-5" /> Historial de Evaluaciones
          </h2>
          <div className="grid gap-3">
            {assessments.map((a) => (
              <Card key={a.id} className="hover:shadow-sm transition-shadow">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium">{a.title}</CardTitle>
                    <span className="text-lg font-bold text-blue-600">{a.final_grade}</span>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    {a.courses?.name}
                    {a.students ? ` • ${a.students.first_name} ${a.students.last_name}` : ""}
                    {a.rubrics ? ` • Rúbrica: ${a.rubrics.name}` : ""}
                    {" • "}
                    {new Date(a.created_at).toLocaleDateString("es-CL", {
                      day: "numeric", month: "short", year: "numeric"
                    })}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
