import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import {
  getInstitutionalDocuments,
  getInstitutionalDocumentContext,
} from "@/app/actions/institutional-documents";
import { getCourses } from "@/app/actions/courses";
import { GenerateInstitutionalDocumentButton } from "@/components/institutional-documents/generate-institutional-document-button";
import { InstitutionalDocumentForm } from "@/components/institutional-documents/institutional-document-form";
import { InstitutionalDocumentList } from "@/components/institutional-documents/institutional-document-list";
import { InstitutionalDocumentContextCard } from "@/components/institutional-documents/institutional-document-context-card";
import { BookOpen, Info } from "lucide-react";
import { PROFEA_COPY } from "@/lib/copy/profea-copy";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export const metadata: Metadata = {
  title: "Documentos escolares | PROFEA",
  description: "Crea y gestiona documentos escolares para reuniones, UTP, coordinación interna y seguimiento pedagógico.",
};

const EMPTY_CONTEXT = {
  coursesCount: 0,
  studentsCount: 0,
  evaluationsCount: 0,
  alertsCount: 0,
  pendingTasksCount: 0,
  weeklySummariesCount: 0,
  reinforcementCount: 0,
  resourcesCount: 0,
  questionsCount: 0,
  qualityChecksCount: 0,
  lowGradesCount: 0,
};

export default async function InstitutionalDocumentsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [documents, context, courses] = user
    ? await Promise.all([
        getInstitutionalDocuments(),
        getInstitutionalDocumentContext(),
        getCourses(),
      ])
    : [[], { summary: EMPTY_CONTEXT }, []];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <BookOpen className="w-7 h-7 sm:w-8 sm:h-8" /> Documentos escolares
        </h1>
        <p className="text-muted-foreground mt-2">
          Crea y gestiona documentos escolares para reuniones, UTP, coordinación interna y seguimiento pedagógico.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Inicia sesión para generar informes de UTP, actas y planes de apoyo
            con tus datos reales.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      {user && (
        <div className="bg-muted/40 border border-border rounded-lg px-4 py-2.5 text-xs text-muted-foreground space-y-0.5">
          <p>{PROFEA_COPY.aiDraftNotice}</p>
          <p>Los documentos exportados son borradores editables y deben ser revisados antes de su uso formal.</p>
        </div>
      )}

      <InstitutionalDocumentContextCard summary={context.summary} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Tus documentos</h2>
        <div className="flex flex-wrap gap-2">
          <InstitutionalDocumentForm courses={courses} />
          <GenerateInstitutionalDocumentButton courses={courses} />
        </div>
      </div>

      <InstitutionalDocumentList documents={documents} />
    </div>
  );
}
