"use client";

import { useState, useTransition } from "react";
import { exportEvaluationToSigeAction } from "@/app/actions/sige-export";
import type { SigeExportResult } from "@/lib/export/sige-exporter";
import { Button } from "@/components/ui/button";
import {
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";

interface SigeExportButtonProps {
  evaluationId: string;
  evaluationTitle?: string;
  className?: string;
}

export function SigeExportButton({
  evaluationId,
  evaluationTitle,
  className,
}: SigeExportButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [exportResult, setExportResult] = useState<SigeExportResult | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await exportEvaluationToSigeAction(evaluationId);
        if (result.success) {
          setExportResult(result);
          setIsOpen(true);
        } else {
          setError(result.issues[0]?.message || "Error al generar la exportación SIGE");
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error inesperado al exportar");
      }
    });
  };

  const handleDownloadCsv = () => {
    if (!exportResult) return;

    const blob = new Blob([exportResult.content], {
      type: exportResult.mimeType || "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exportResult.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={handleExport}
        disabled={isPending}
        className={className}
        title="Descargar archivo para SIGE MINEDUC"
        data-testid={`export-sige-button-${evaluationId}`}
      >
        {isPending ? (
          <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
        ) : (
          <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600 dark:text-emerald-400" />
        )}
        Descargar archivo para SIGE
      </Button>

      {/* Verification & Download Modal */}
      {isOpen && exportResult && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-card border border-border shadow-xl rounded-2xl max-w-lg w-full p-6 space-y-5 text-foreground relative">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground p-1 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3">
              <div className="p-3 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-xl">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">
                  Planilla Oficial SIGE (MINEDUC)
                </h3>
                <p className="text-xs text-muted-foreground">
                  {evaluationTitle || "Evaluación"} • Compatible con el formato de carga de actas del Ministerio de Educación de Chile.
                </p>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 p-3 bg-muted/40 rounded-xl border border-border/60 text-center text-xs">
              <div>
                <span className="block text-muted-foreground">Estudiantes</span>
                <span className="font-bold text-base text-foreground">
                  {exportResult.rowCount}
                </span>
              </div>
              <div>
                <span className="block text-muted-foreground">RUTs Verificados</span>
                <span className="font-bold text-base text-emerald-600 dark:text-emerald-400">
                  {exportResult.validRutsCount}
                </span>
              </div>
              <div>
                <span className="block text-muted-foreground">Alertas / Sin RUT</span>
                <span
                  className={`font-bold text-base ${
                    exportResult.invalidRutsCount > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-muted-foreground"
                  }`}
                >
                  {exportResult.invalidRutsCount}
                </span>
              </div>
            </div>

            {/* Warnings list if any */}
            {exportResult.issues.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-1.5 p-3 rounded-lg border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-900 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Observaciones de Validación ({exportResult.issues.length}):
                </div>
                {exportResult.issues.slice(0, 5).map((issue, idx) => (
                  <p key={idx} className="text-amber-700 dark:text-amber-300/90 truncate">
                    • <strong>{issue.studentName}:</strong> {issue.message}
                  </p>
                ))}
                {exportResult.issues.length > 5 && (
                  <p className="text-muted-foreground italic text-[11px]">
                    ... y {exportResult.issues.length - 5} observaciones más incluidas en el archivo.
                  </p>
                )}
              </div>
            )}

            <div className="text-xs text-muted-foreground space-y-1 bg-muted/20 p-3 rounded-lg border border-border/40">
              <div className="flex items-center gap-1.5 text-foreground font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Archivo preparado con separador de punto y coma (;) y codificación UTF-8 con BOM.
              </div>
              <p>
                Abre automáticamente en Excel sin caracteres extraños y cumple con las columnas requeridas por el portal SIGE.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsOpen(false)}
              >
                Cerrar
              </Button>
              <Button
                size="sm"
                onClick={handleDownloadCsv}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                data-testid="confirm-download-sige-csv"
              >
                <Download className="w-4 h-4 mr-1.5" /> Descargar {exportResult.filename}
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="text-xs text-red-500 mt-1" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
