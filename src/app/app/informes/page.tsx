import { getCourses } from "@/app/actions/courses";
import { listPedagogicalReports } from "@/app/actions/reports-persistence";
import { ReportWizard } from "@/components/reports/report-wizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Clock, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { DownloadDocxButton } from "@/components/export/download-docx-button";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import Link from "next/link";

export default async function InformesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const courses = user ? await getCourses() : [];

  let documents: import("@/lib/supabase/repositories/persistence-types").PedagogicalReport[] = [];
  if (user) {
    const result = await listPedagogicalReports();
    if (!result.ok) {
      return (
        <div className="space-y-8 max-w-4xl mx-auto p-4">
          <div className="bg-destructive/10 text-destructive p-4 rounded-md">
            Hubo un problema al cargar los informes. Por favor, intenta de nuevo más tarde.
          </div>
        </div>
      );
    }
    documents = result.data;
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <FileText className="w-8 h-8" /> Informes de estudiantes
        </h1>
        <p className="text-muted-foreground mt-2">
          Genera informes de estudiantes con apoyo de IA, siempre revisables y aprobados por el docente.
        </p>
        {user && (
          <p className="text-xs text-muted-foreground mt-1">{PROFEA_COPY.aiDraftNotice}</p>
        )}
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Explora el generador de informes.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para generar informes reales con tu estilo personal.
          </p>
        </div>
      )}

      {/* Wizard */}
      {courses.length === 0 && user ? (
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30">
          <CardContent className="pt-6 text-center space-y-3">
            <FileText className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-semibold text-foreground">Primero crea un curso</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Para generar informes necesitas tener al menos un curso con alumnos registrados.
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
        <ReportWizard courses={courses} />
      )}

      {/* Report History */}
      {documents.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
              <Clock className="w-5 h-5" /> Historial de Informes
            </h2>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            Puedes descargar los informes como DOCX para revisarlos, editarlos y compartirlos según el protocolo de tu establecimiento.
          </p>
          <div className="grid gap-4">
            {documents.map((doc) => (
              <Card key={doc.id} className="hover:shadow-sm transition-shadow">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-medium">
                      <Link href={`/app/informes/${doc.id}`} className="flex items-center gap-2 hover:underline text-primary">
                        <FileText className="w-4 h-4 text-blue-500" />
                        {doc.report_type === "informe_semestral" ? "Informe Semestral" :
                         doc.report_type === "informe_conductual" ? "Informe Conductual" :
                         doc.report_type === "informe_progreso" ? "Informe de Progreso" :
                         doc.report_type === "informe_personalidad" ? "Informe de Personalidad" :
                         "Informe"}
                      </Link>
                    </CardTitle>
                    <div className="flex items-center gap-2 shrink-0">
                      {doc.status === "archived" && (
                        <span className="bg-secondary px-2 py-0.5 rounded-full text-xs font-medium">Archivado</span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {new Date(doc.created_at).toLocaleDateString("es-CL", {
                          day: "numeric", month: "short", year: "numeric",
                        })}
                      </span>
                      {doc.status === "approved" && (doc.teacher_edited_content || doc.ai_draft_content) && (
                        <DownloadDocxButton href={`/api/exports/report/${doc.id}`} />
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-foreground line-clamp-3">
                    {doc.teacher_edited_content || doc.ai_draft_content}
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
