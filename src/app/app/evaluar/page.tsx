import { getCourses } from "@/app/actions/courses";
import { getRubrics } from "@/app/actions/rubrics";
import { getAssessments } from "@/app/actions/assessments";
import { RubricBuilder } from "@/components/grading/rubric-builder";
import { AssessmentWizard } from "@/components/grading/assessment-wizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, Clock, BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";

// Extender límite de ejecución al máximo del plan Hobby de Vercel (60s)
export const maxDuration = 60;

export default async function EvaluarPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicAppEmptyState
        title="Evalúa trabajos con IA"
        description="Crea rúbricas, sube trabajos de estudiantes y deja que PROFEA sugiera notas y retroalimentación detallada."
        featureList={["Corrección asistida por IA", "Rúbricas personalizadas", "Historial de evaluaciones por alumno"]}
      />
    );
  }

  const [courses, rubrics, assessments] = await Promise.all([
    getCourses(),
    getRubrics(),
    getAssessments(),
  ]);

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Evaluación Asistida</h1>
        <p className="text-muted-foreground mt-2">
          Crea rúbricas y evalúa respuestas de tus alumnos con sugerencias de IA. La nota final siempre la decides tú.
        </p>
      </div>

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
        <AssessmentWizard courses={courses} rubrics={rubrics} />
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
