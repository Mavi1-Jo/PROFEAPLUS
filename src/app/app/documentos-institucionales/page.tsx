import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";
import { 
  getInstitutionalDocuments, 
  getInstitutionalDocumentContext 
} from "@/app/actions/institutional-documents";
import { getCourses } from "@/app/actions/courses";
import { GenerateInstitutionalDocumentButton } from "@/components/institutional-documents/generate-institutional-document-button";
import { InstitutionalDocumentForm } from "@/components/institutional-documents/institutional-document-form";
import { InstitutionalDocumentList } from "@/components/institutional-documents/institutional-document-list";
import { InstitutionalDocumentContextCard } from "@/components/institutional-documents/institutional-document-context-card";

export const metadata: Metadata = {
  title: "Documentos Institucionales | PROFEA",
  description: "Gestión avanzada de documentos formales, actas e informes institucionales.",
};

export default async function InstitutionalDocumentsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Documentos Institucionales</h1>
          <p className="text-muted-foreground">Gestión de informes formales y actas (Demo Mode)</p>
        </div>
        <PublicAppEmptyState
          title="Modo Exploración Pública"
          description="Inicia sesión para generar informes de UTP, actas de reunión y planes de apoyo usando datos reales con asistencia de IA."
        />
        <div className="flex gap-4">
          <GenerateInstitutionalDocumentButton courses={[]} />
          <InstitutionalDocumentForm courses={[]} />
        </div>
        <InstitutionalDocumentContextCard summary={{
          coursesCount: 0, studentsCount: 0, evaluationsCount: 0, alertsCount: 0,
          pendingTasksCount: 0, weeklySummariesCount: 0, reinforcementCount: 0,
          resourcesCount: 0, questionsCount: 0, qualityChecksCount: 0, lowGradesCount: 0
        }} />
        <InstitutionalDocumentList documents={[]} />
      </div>
    );
  }

  const [documents, context, courses] = await Promise.all([
    getInstitutionalDocuments(),
    getInstitutionalDocumentContext(),
    getCourses()
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Documentos Institucionales</h1>
        <p className="text-muted-foreground">
          Genera y gestiona informes formales con el apoyo de IA y contexto real.
        </p>
      </div>

      <InstitutionalDocumentContextCard summary={context.summary} />

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Tus Documentos</h2>
        <div className="flex gap-2">
          <InstitutionalDocumentForm courses={courses} />
          <GenerateInstitutionalDocumentButton courses={courses} />
        </div>
      </div>

      <InstitutionalDocumentList documents={documents} />
    </div>
  );
}
