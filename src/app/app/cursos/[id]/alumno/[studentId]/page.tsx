import { createClient } from "@/lib/supabase/server";
import { getStudentHistory, getStudentMemory } from "@/app/actions/memory";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BookOpen, Lightbulb, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GenerateMemoryButton } from "@/components/memory/generate-memory-button";
import { Markdown } from "@/components/ui/markdown";
import { EditStudentModal } from "@/components/courses/edit-student-modal";
import { DeleteStudentButton } from "@/components/courses/delete-student-button";
import { StudentHistoryTimeline } from "@/components/students/student-history-timeline";
import { GuardianConsentModal } from "@/components/students/guardian-consent-modal";
import { getStudentEvidencePortfolio } from "@/app/actions/evidence-center";
import { StudentEvidenceCenter } from "@/components/students/student-evidence-center";
import { memoryIsOutdated } from "@/lib/students/memory-freshness";

export default async function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string; studentId: string }>;
}) {
  const { id: courseId, studentId } = await params;
  const supabase = await createClient();

  const { data: student } = await supabase
    .from("students")
    .select("*, courses(name)")
    .eq("id", studentId)
    .eq("course_id", courseId)
    .single();

  if (!student) notFound();

  const [history, memory, portfolioRes] = await Promise.all([
    getStudentHistory(studentId),
    getStudentMemory(studentId),
    getStudentEvidencePortfolio(studentId),
  ]);

  const content = memory?.content_json;
  const memoryOutdated = history.success && memoryIsOutdated(memory?.updated_at, history.events);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Link href={`/app/cursos/${courseId}`} className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-2 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" /> Volver a {student.courses?.name || "curso"}
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">
              {student.first_name} {student.last_name || ""}
            </h1>
            <div className="flex items-center gap-1.5 mt-1">
              <GuardianConsentModal
                studentId={studentId}
                studentName={student.first_name}
                guardianName={student.guardian_name}
                guardianPhone={student.guardian_phone}
                initialConsentStatus={student.guardian_consent_status}
              />
              <EditStudentModal student={student} />
              <DeleteStudentButton
                studentId={studentId}
                studentName={[student.first_name, student.last_name].filter(Boolean).join(" ")}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mt-1.5">
            {student.guardian_name && (
              <span>Apoderado: <strong className="text-foreground">{student.guardian_name}</strong></span>
            )}
            {student.guardian_phone && (
              <span>Tel: <strong className="text-foreground">{student.guardian_phone}</strong></span>
            )}
            <span>
              Consentimiento:{" "}
              <strong className={
                student.guardian_consent_status === "GRANTED" ? "text-emerald-600 font-semibold" :
                student.guardian_consent_status === "REVOKED" ? "text-red-600 font-semibold" :
                "text-amber-600 font-semibold"
              }>
                {student.guardian_consent_status === "GRANTED" ? "Autorizado" : student.guardian_consent_status === "REVOKED" ? "Revocado" : "Pendiente"}
              </strong>
            </span>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Notas del profesor: {student.notes || "Sin observaciones iniciales."}
          </p>
        </div>
        <GenerateMemoryButton
          studentId={studentId}
          courseId={courseId}
          history={history}
          hasExistingMemory={!!memory}
        />
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card className="border-indigo-100 shadow-sm relative overflow-hidden h-full">
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center text-xl">
                <Lightbulb className="w-5 h-5 mr-2 text-amber-500" />
                Memoria Pedagógica
              </CardTitle>
              <CardDescription>Resumen evolutivo generado por IA</CardDescription>
            </CardHeader>
            <CardContent>
              {!memory ? (
                <div className="p-8 mt-4 text-center bg-muted/50 rounded-md border border-dashed border-border">
                  <BookOpen className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                  <p className="text-muted-foreground font-medium">No hay memoria pedagógica generada aún.</p>
                  <p className="text-sm text-muted-foreground mt-1">Haz clic en generar para resumir el historial pedagógico y antecedentes de aprendizaje del estudiante.</p>
                </div>
              ) : (
                <div className="space-y-6 animate-fade-in mt-2">
                  {memoryOutdated && (
                    <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                      Hay antecedentes nuevos o modificados después de esta memoria. Revísala antes de usarla.
                    </p>
                  )}
                  <div>
                    <h4 className="font-semibold text-foreground flex items-center mb-2">
                       <TrendingUp className="w-4 h-4 mr-1 text-green-600" /> Fortalezas Detectadas
                    </h4>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                      {(Array.isArray(content?.strengths) ? content.strengths : []).map((s: unknown, i: number) => <li key={i}><Markdown content={String(s)} className="inline" /></li>)}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground mb-2 flex items-center">
                      <span className="w-2 h-2 rounded-full bg-orange-400 mr-2"></span> 
                      Áreas de Mejora
                    </h4>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                      {(Array.isArray(content?.improvements) ? content.improvements : []).map((s: unknown, i: number) => <li key={i}><Markdown content={String(s)} className="inline" /></li>)}
                    </ul>
                  </div>
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 p-4 rounded-xl border border-blue-100/50 dark:border-blue-900/50">
                    <h4 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">Evolución General</h4>
                    <Markdown content={typeof content?.evolution === 'string' ? content.evolution : ""} className="text-sm text-blue-800 dark:text-blue-200 leading-relaxed" />
                  </div>
                  <div className="bg-indigo-50/70 dark:bg-indigo-950/30 p-4 rounded-xl border border-indigo-100/50 dark:border-indigo-900/50">
                    <h4 className="font-semibold text-indigo-900 dark:text-indigo-300 mb-2">Plan de Acción / Sugerencias</h4>
                    <Markdown content={typeof content?.action_plan === 'string' ? content.action_plan : ""} className="text-sm text-indigo-800 dark:text-indigo-200 leading-relaxed" />
                  </div>
                  
                  <p className="text-xs text-right text-muted-foreground">Última actualización: {new Date(memory.updated_at).toLocaleDateString("es-CL")}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <StudentHistoryTimeline
            events={history.success ? history.events : []}
            error={!history.success ? history.error : null}
          />
        </div>
      </div>

      {/* P1-03: Evidence Center & Longitudinal Portfolio */}
      {portfolioRes.success && portfolioRes.portfolio && (
        <StudentEvidenceCenter
          studentId={studentId}
          courseId={courseId}
          studentName={[student.first_name, student.last_name].filter(Boolean).join(" ")}
          courseName={student.courses?.name || "Curso"}
          initialPortfolio={portfolioRes.portfolio}
          initialAlerts={portfolioRes.alerts || []}
          initialItems={portfolioRes.items || []}
        />
      )}
    </div>
  );
}
