"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  FileOutput,
  Download,
  Loader2,
  FileText,
  Info,
  ClipboardList,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { exportTestPrepDocumentDocx, exportTestPrepDocumentPdf } from "@/app/actions/test-prep";
import type {
  TestPrepExportSummary,
  TestPrepDocumentStatus,
} from "@/app/actions/test-prep";

interface TestPrepExportPanelProps {
  documentId: string;
  status: TestPrepDocumentStatus;
  hasQuestions: boolean;
  exports: TestPrepExportSummary[];
}

function filenameFromId(exportId: string, format: "docx" | "pdf"): string {
  return `preparacion-prueba-${exportId.slice(0, 8)}.${format}`;
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TestPrepExportPanel({
  documentId,
  status,
  hasQuestions,
  exports,
}: TestPrepExportPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [lastFilename, setLastFilename] = useState<string | null>(null);

  const canExport =
    hasQuestions &&
    ["generated", "reviewed"].includes(status);

  const readyExports = exports
    .filter((e) => e.status === "ready")
    .slice(0, 3);

  // PROFEA-191: la exportación a PDF existía y ningún botón la ofrecía.
  const [format, setFormat] = useState<"docx" | "pdf">("docx");

  function handleGenerate(next: "docx" | "pdf") {
    setFormat(next);
    setError(null);
    setLastFilename(null);
    startTransition(async () => {
      const result =
        next === "pdf"
          ? await exportTestPrepDocumentPdf(documentId)
          : await exportTestPrepDocumentDocx(documentId);
      if (result.ok) {
        setLastFilename(result.data.filename);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <FileOutput className="w-4 h-4" />
          Exportaciones
          {exports.length > 0 && (
            <span className="text-muted-foreground font-normal">
              ({exports.length})
            </span>
          )}
        </h2>
      </div>

      {!canExport ? (
        <div className="border rounded-xl bg-muted/20 p-6 text-center space-y-2">
          <FileOutput className="w-8 h-8 text-muted-foreground/30 mx-auto" />
          <p className="text-sm font-medium text-foreground">
            {status === "archived"
              ? "Material archivado"
              : "Preguntas necesarias para exportar"}
          </p>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            {status === "archived"
              ? "Este material está archivado y no puede exportarse."
              : "Primero genera las preguntas finales para poder descargar el documento."}
          </p>
        </div>
      ) : (
        <div className="border rounded-xl bg-card overflow-hidden">
          {/* Generate DOCX */}
          <div className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">
                  Exportar DOCX o PDF
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 max-w-lg">
                  Descarga la versión docente, en Word editable o en PDF, con las
                  preguntas ordenadas y la clave de respuestas al final.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-primary shrink-0" />
              <p className="text-[11px] text-muted-foreground">
                Esta acción no usa cuota de IA. Usa el contenido ya generado.
              </p>
            </div>

            {error && (
              <p className="text-xs text-destructive">{error}</p>
            )}

            {lastFilename && !isPending && (
              <p className="text-xs text-green-600 dark:text-green-400">
                ✓ Archivo generado: {lastFilename}
              </p>
            )}

            <button
              type="button"
              onClick={() => handleGenerate("docx")}
              disabled={isPending}
              className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending && format === "docx" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando DOCX…
                </>
              ) : (
                <>
                  <FileOutput className="w-4 h-4" />
                  Generar DOCX
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate("pdf")}
              disabled={isPending}
              className="ml-3 inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending && format === "pdf" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando PDF…
                </>
              ) : (
                <>
                  <FileOutput className="w-4 h-4" />
                  Generar PDF
                </>
              )}
            </button>
            
            <Link href={`/app/evaluaciones?from=test-prep&testPrepId=${documentId}`}>
              <Button
                type="button"
                className="ml-3 inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
              >
                <ClipboardList className="w-4 h-4" />
                Crear Evaluación Grupal
              </Button>
            </Link>
          </div>

          {/* Export history */}
          {readyExports.length > 0 && (
            <div className="border-t divide-y">
              {readyExports.map((exp) => {
                const filename = filenameFromId(exp.id, exp.format);
                const dateStr = new Date(exp.created_at).toLocaleDateString(
                  "es-CL",
                  { day: "numeric", month: "short", year: "numeric" }
                );
                const size = formatBytes(exp.file_size_bytes);

                return (
                  <div
                    key={exp.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {filename}
                        </p>
                        {exp.audience && (
                          <p className="text-[11px] font-medium text-foreground">
                            {exp.audience === "student"
                              ? "Versión estudiante, sin respuestas"
                              : "Versión docente"}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {dateStr}
                          {size ? ` · ${size}` : ""}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`/api/exports/test-prep/${exp.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
