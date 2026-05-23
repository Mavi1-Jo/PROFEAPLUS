import { FileText, ChevronDown } from "lucide-react";
import type { MonthlyPlanDocument, MonthlyPlanDocumentType } from "@/app/actions/monthly-planning";

const DOCUMENT_TYPE_LABELS: Record<MonthlyPlanDocumentType, string> = {
  oa_curriculum: "OA / Currículum",
  temario: "Temario",
  pauta_utp: "Pauta UTP",
  planificacion: "Planificación institucional",
  programa: "Programa de estudio",
  otro: "Otro documento",
};

const DOCUMENT_TYPE_COLORS: Record<MonthlyPlanDocumentType, string> = {
  oa_curriculum: "bg-green-100 text-green-700",
  temario: "bg-blue-100 text-blue-700",
  pauta_utp: "bg-amber-100 text-amber-700",
  planificacion: "bg-indigo-100 text-indigo-700",
  programa: "bg-purple-100 text-purple-700",
  otro: "bg-gray-100 text-gray-600",
};

const PREVIEW_LENGTH = 160;

interface MonthlyPlanDocumentsListProps {
  documents: MonthlyPlanDocument[];
}

export function MonthlyPlanDocumentsList({ documents }: MonthlyPlanDocumentsListProps) {
  if (documents.length === 0) {
    return (
      <div className="text-center py-8 space-y-2">
        <FileText className="w-8 h-8 text-muted-foreground/30 mx-auto" />
        <p className="text-sm text-muted-foreground">
          Aún no has agregado un documento base.
        </p>
        <p className="text-xs text-muted-foreground">
          Usa el formulario de arriba para pegar tu temario, OA o pauta.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {documents.map((doc) => {
        const docType = doc.document_type as MonthlyPlanDocumentType | null;
        const charCount = doc.content_text?.length ?? 0;
        const preview = doc.content_text
          ? doc.content_text.slice(0, PREVIEW_LENGTH).trimEnd() +
            (doc.content_text.length > PREVIEW_LENGTH ? "…" : "")
          : null;

        return (
          <div key={doc.id} className="border rounded-lg p-3 bg-card space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug">{doc.document_name}</p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {docType && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          DOCUMENT_TYPE_COLORS[docType] ?? "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {DOCUMENT_TYPE_LABELS[docType] ?? docType}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full text-xs bg-green-50 text-green-700 font-medium">
                      Guardado
                    </span>
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] text-muted-foreground">
                  {charCount.toLocaleString("es-CL")} caracteres
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {new Date(doc.created_at).toLocaleDateString("es-CL")}
                </p>
              </div>
            </div>

            {preview && (
              <p className="text-xs text-muted-foreground bg-muted/40 rounded-md px-3 py-2 leading-relaxed">
                {preview}
              </p>
            )}

            {charCount > PREVIEW_LENGTH && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <ChevronDown className="w-3 h-3" />
                Mostrando vista previa — el documento completo está guardado
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
