import { createClient } from "@/lib/supabase/server";
import { getStudentHistory, getStudentMemory } from "@/app/actions/memory";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BookOpen, Clock, Lightbulb, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GenerateMemoryButton } from "@/components/memory/generate-memory-button";
import { Markdown } from "@/components/ui/markdown";
import { EditStudentModal } from "@/components/courses/edit-student-modal";
import { DeleteStudentButton } from "@/components/courses/delete-student-button";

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
    .single();

  if (!student) notFound();

  const history = await getStudentHistory(studentId);
  const memory = await getStudentMemory(studentId);

  const hasHistory = history.documents.length > 0 || history.assessments.length > 0 || history.messages.length > 0;
  const content = memory?.content_json;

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
            <div className="flex gap-0.5 mt-1">
              <EditStudentModal student={student} />
              <DeleteStudentButton
                studentId={studentId}
                studentName={[student.first_name, student.last_name].filter(Boolean).join(" ")}
              />
            </div>
          </div>
          <p className="text-muted-foreground mt-1">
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
                  <p className="text-sm text-muted-foreground mt-1">Haz clic en generar para resumir el historial clínico del alumno.</p>
                </div>
              ) : (
                <div className="space-y-6 animate-fade-in mt-2">
                  <div>
                    <h4 className="font-semibold text-foreground flex items-center mb-2">
                       <TrendingUp className="w-4 h-4 mr-1 text-green-600" /> Fortalezas Detectadas
                    </h4>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                      {(content.strengths || []).map((s: string, i: number) => <li key={i}><Markdown content={s} className="inline" /></li>)}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground mb-2 flex items-center">
                      <span className="w-2 h-2 rounded-full bg-orange-400 mr-2"></span> 
                      Áreas de Mejora
                    </h4>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-foreground">
                      {(content.improvements || []).map((s: string, i: number) => <li key={i}><Markdown content={s} className="inline" /></li>)}
                    </ul>
                  </div>
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 p-4 rounded-xl border border-blue-100/50 dark:border-blue-900/50">
                    <h4 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">Evolución General</h4>
                    <Markdown content={content.evolution} className="text-sm text-blue-800 dark:text-blue-200 leading-relaxed" />
                  </div>
                  <div className="bg-indigo-50/70 dark:bg-indigo-950/30 p-4 rounded-xl border border-indigo-100/50 dark:border-indigo-900/50">
                    <h4 className="font-semibold text-indigo-900 dark:text-indigo-300 mb-2">Plan de Acción / Sugerencias</h4>
                    <Markdown content={content.action_plan} className="text-sm text-indigo-800 dark:text-indigo-200 leading-relaxed" />
                  </div>
                  
                  <p className="text-xs text-right text-muted-foreground">Última actualización: {new Date(memory.updated_at).toLocaleDateString()}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
                Historial Alumno
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!hasHistory ? (
                <p className="text-sm text-muted-foreground text-center py-6 bg-muted rounded-lg">No hay interacciones registradas aún en el semestre.</p>
              ) : (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-muted-foreground tracking-wider uppercase mb-1">Total: {history.documents.length + history.assessments.length + history.messages.length} registros</div>
                  
                  {history.documents.map((d: { id: string; created_at: string; doc_type: string }) => (
                    <div key={d.id} className="text-sm pb-3 border-b last:border-0 border-border">
                      <div className="flex justify-between items-start">
                        <span className="font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-xs mb-1 inline-block">Informe</span>
                        <span className="text-[10px] text-muted-foreground">{new Date(d.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{d.doc_type}</p>
                    </div>
                  ))}
                  {history.assessments.map((a: { id: string; created_at: string; title: string; final_grade?: string }) => (
                    <div key={a.id} className="text-sm pb-3 border-b last:border-0 border-border">
                      <div className="flex justify-between items-start">
                        <span className="font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded text-xs mb-1 inline-block">Evaluación</span>
                        <span className="text-[10px] text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 font-medium">{a.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Nota Final: {a.final_grade || "Pendiente"}</p>
                    </div>
                  ))}
                  {history.messages.map((m: { id: string; created_at: string; message_type: string; tone: string }) => (
                    <div key={m.id} className="text-sm pb-3 border-b last:border-0 border-border">
                       <div className="flex justify-between items-start">
                        <span className="font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs mb-1 inline-block">Comunicación</span>
                        <span className="text-[10px] text-muted-foreground">{new Date(m.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 capitalize">{m.message_type} • Tono {m.tone}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
