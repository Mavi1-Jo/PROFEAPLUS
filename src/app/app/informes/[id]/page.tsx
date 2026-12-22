import { getPedagogicalReport } from "@/app/actions/reports-persistence";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import Link from "next/link";
import { ReportEditor } from "@/components/reports/report-editor";
import { ArchiveReportButton } from "@/components/reports/archive-report-button";

export default async function InformeDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const result = await getPedagogicalReport(resolvedParams.id);

  if (!result.ok) {
    notFound();
  }

  const doc = result.data;
  const content = doc.teacher_edited_content || doc.ai_draft_content || "Sin contenido";

  const isArchived = doc.status === "archived";
  const statusLabel = doc.status === "approved" ? "Aprobado" : isArchived ? "Archivado" : "Borrador";

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/app/informes" className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-2.5 h-8 text-sm font-medium hover:bg-muted hover:text-foreground transition-all select-none">
            <ArrowLeft className="w-4 h-4 mr-2" /> Volver a informes
          </Link>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-2">
            <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {new Date(doc.created_at).toLocaleDateString("es-CL")}</span>
            {isArchived && doc.archived_at && (
              <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> Archivado el {new Date(doc.archived_at).toLocaleDateString("es-CL")}</span>
            )}
            <span className="bg-secondary px-2 py-0.5 rounded-full text-xs font-medium">{statusLabel}</span>
            <span className="bg-secondary px-2 py-0.5 rounded-full text-xs font-medium uppercase">{doc.report_type.replace('_', ' ')}</span>
          </div>
        </div>
        {!isArchived && <ArchiveReportButton reportId={doc.id} />}
      </div>

      {doc.status !== "draft" ? (
        <div className="bg-card border rounded-lg shadow-sm">
          <div className="p-6 border-b">
            <h1 className="text-2xl font-bold">{doc.title}</h1>
            {doc.status === "approved" && (
              <p className="text-sm text-muted-foreground mt-2" data-testid="report-approved-readonly-note">
                Este informe ya está aprobado y no se puede editar. Si necesitas cambios, genera un informe nuevo.
              </p>
            )}
          </div>
          <div className="p-6 whitespace-pre-wrap text-foreground">
            {content}
          </div>
        </div>
      ) : (
        <ReportEditor 
          reportId={doc.id} 
          initialTitle={doc.title} 
          initialContent={content} 
        />
      )}
    </div>
  );
}
