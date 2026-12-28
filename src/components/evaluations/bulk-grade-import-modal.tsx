"use client";

import { useState, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Upload,
  Download,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  GraduationCap,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import {
  parseGradeCsv,
  generateGradeCsvTemplate,
  IMPORTABLE_GRADE_FIELDS,
  type GradeField,
  type GradeColumnMapping,
  type ParsedGradeRow,
  type EvaluationRosterStudent,
} from "@/lib/csv/grade-csv-parser";
import {
  getEvaluationRosterForGradeImport,
  importGradesBulk,
  type GradeImportRowPayload,
} from "@/app/actions/bulk-grades";

interface Props {
  evaluationId: string;
  evaluationTitle: string;
  courseName?: string;
}

type Step = "UPLOAD" | "MAPPING" | "PREVIEW" | "RESULT";

export function BulkGradeImportModal({ evaluationId, evaluationTitle, courseName }: Props) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("UPLOAD");

  // Roster & CSV State
  const [roster, setRoster] = useState<EvaluationRosterStudent[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [csvContent, setCsvContent] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<GradeColumnMapping>({});
  const [parsedRows, setParsedRows] = useState<ParsedGradeRow[]>([]);

  // Submission & Result state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [importResult, setImportResult] = useState<{ importedCount: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  function requireAuth(): boolean {
    if (!isLoading && !isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  async function handleOpenChange(v: boolean) {
    if (v && !requireAuth()) return;
    setOpen(v);
    if (v) {
      resetState();
      setLoadingRoster(true);
      try {
        const res = await getEvaluationRosterForGradeImport(evaluationId);
        if (res.success && res.roster) {
          setRoster(res.roster);
        } else {
          toast.error(res.error || "No se pudo cargar la nómina de la evaluación.");
        }
      } catch (err) {
        toast.error("Error al conectar con el servidor.");
      } finally {
        setLoadingRoster(false);
      }
    }
  }

  function resetState() {
    setStep("UPLOAD");
    setFileName("");
    setCsvContent("");
    setHeaders([]);
    setMapping({});
    setParsedRows([]);
    setImportResult(null);
  }

  function handleDownloadTemplate() {
    if (roster.length === 0) {
      toast.error("No hay alumnos registrados en esta evaluación para generar la plantilla.");
      return;
    }

    const csvData = generateGradeCsvTemplate(
      evaluationTitle,
      roster.map((r) => ({
        studentId: r.studentId,
        firstName: r.firstName,
        lastName: r.lastName,
      }))
    );

    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const sanitizedTitle = evaluationTitle.toLowerCase().replace(/[^a-z0-9]/gi, "_").slice(0, 30);
    link.download = `plantilla_notas_${sanitizedTitle}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Plantilla descargada exitosamente.");
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("El archivo debe ser un archivo CSV (.csv). Si tienes un archivo Excel (.xlsx), guárdalo como 'CSV (delimitado por comas)' antes de subir.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("El archivo excede el tamaño máximo permitido de 2 MB.");
      return;
    }

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (event) => {
      const content = event.target?.result as string;
      setCsvContent(content);

      try {
        const parseResult = parseGradeCsv(content, roster);
        if (parseResult.headers.length === 0) {
          toast.error("El archivo CSV está vacío o no contiene encabezados válidos.");
          return;
        }

        setHeaders(parseResult.headers);
        setMapping(parseResult.suggestedMapping);
        setParsedRows(parseResult.rows);

        // Check if essential columns (grade and either student_id or first_name) are mapped
        const mappedFields = new Set(Object.values(parseResult.suggestedMapping));
        const hasGrade = mappedFields.has("grade");
        const hasStudent = mappedFields.has("student_id") || mappedFields.has("first_name");

        if (hasGrade && hasStudent) {
          setStep("PREVIEW");
          toast.success(`Archivo cargado: ${parseResult.summary.total} filas detectadas.`);
        } else {
          setStep("MAPPING");
          toast.info("Confirma la correspondencia de columnas antes de continuar.");
        }
      } catch (err) {
        toast.error("Ocurrió un error al procesar el archivo CSV. Revisa el formato e intenta nuevamente.");
      }
    };

    reader.onerror = () => {
      toast.error("Error al leer el archivo en el navegador.");
    };

    reader.readAsText(file, "UTF-8");
  }

  function handleMappingChange(header: string, field: GradeField | null) {
    const newMapping: GradeColumnMapping = { ...mapping, [header]: field };
    setMapping(newMapping);
  }

  function handleConfirmMapping() {
    const mappedValues = Object.values(mapping);
    const hasGrade = mappedValues.includes("grade");
    const hasStudent = mappedValues.includes("student_id") || mappedValues.includes("first_name");

    if (!hasGrade) {
      toast.error("Debes asignar una columna para la 'Nota / Calificación'.");
      return;
    }
    if (!hasStudent) {
      toast.error("Debes asignar al menos 'ID Alumno' o 'Nombre' para identificar a los estudiantes.");
      return;
    }

    const reparseResult = parseGradeCsv(csvContent, roster, mapping);
    setParsedRows(reparseResult.rows);
    setStep("PREVIEW");
  }

  function toggleRowSelection(rowNumber: number) {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.rowNumber === rowNumber) {
          return { ...r, selected: !r.selected };
        }
        return r;
      })
    );
  }

  function toggleSelectAll(select: boolean) {
    setParsedRows((prev) =>
      prev.map((r) => {
        // Do not auto-select hard errors or duplicates
        if (select && (r.status === "ERROR" || r.status === "DUPLICATE" || r.status === "AMBIGUOUS" || r.status === "NOT_FOUND")) {
          return r;
        }
        return { ...r, selected: select };
      })
    );
  }

  async function handleCommitImport() {
    if (!requireAuth()) return;

    const selectedRows = parsedRows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      toast.error("No has seleccionado ninguna calificación para importar.");
      return;
    }

    // Double check that no invalid/unmatched row is selected
    const invalidSelected = selectedRows.filter(
      (r) => !r.matchedStudentId || (r.gradeNumeric == null && !r.gradeText && !r.isAbsent)
    );

    if (invalidSelected.length > 0) {
      toast.error(`Hay ${invalidSelected.length} fila(s) seleccionadas con errores de coincidencia o formato.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: GradeImportRowPayload[] = selectedRows.map((r) => ({
        student_id: r.matchedStudentId!,
        grade_numeric: r.gradeNumeric,
        grade_text: r.gradeText,
        is_absent: r.isAbsent,
      }));

      const res = await importGradesBulk(evaluationId, payload);

      if (res.success) {
        setImportResult({ importedCount: res.importedCount });
        setStep("RESULT");
        toast.success(`Se importaron exitosamente ${res.importedCount} calificaciones.`);
        router.refresh();
      } else {
        toast.error(res.error || "No se pudieron importar las calificaciones.");
      }
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error inesperado al guardar las calificaciones.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // Summary counts from current parsedRows
  const totalCount = parsedRows.length;
  const validCount = parsedRows.filter((r) => r.status === "VALID").length;
  const warningCount = parsedRows.filter((r) => r.status === "WARNING").length;
  const errorCount = parsedRows.filter((r) => r.status === "ERROR").length;
  const ambiguousCount = parsedRows.filter((r) => r.status === "AMBIGUOUS").length;
  const notFoundCount = parsedRows.filter((r) => r.status === "NOT_FOUND").length;
  const duplicateCount = parsedRows.filter((r) => r.status === "DUPLICATE").length;
  const selectedCount = parsedRows.filter((r) => r.selected).length;
  const reimportCount = parsedRows.filter((r) => r.isReimport).length;

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="importar calificaciones"
      />

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger render={
          <Button variant="outline" size="sm" className="gap-1.5 text-xs">
            <Upload className="w-3.5 h-3.5 text-primary" />
            Importar calificaciones
          </Button>
        } />

        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <GraduationCap className="w-5 h-5 text-primary" />
              Importación Masiva de Calificaciones
            </DialogTitle>
            <DialogDescription>
              {evaluationTitle} {courseName ? `• ${courseName}` : ""}
            </DialogDescription>
          </DialogHeader>

          {loadingRoster ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-sm">Cargando nómina de la evaluación...</p>
            </div>
          ) : (
            <>
              {/* STEP 1: UPLOAD */}
              {step === "UPLOAD" && (
                <div className="space-y-6 py-4">
                  <div className="p-4 bg-muted/40 rounded-lg border border-border/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Plantilla oficial de calificaciones</p>
                      <p className="text-xs text-muted-foreground">
                        Descarga un archivo CSV prellenado con los nombres y los ID únicos de los {roster.length} alumnos de esta evaluación.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="gap-2 shrink-0"
                      onClick={handleDownloadTemplate}
                    >
                      <Download className="w-4 h-4" />
                      Descargar plantilla
                    </Button>
                  </div>

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 transition-colors rounded-xl p-8 text-center cursor-pointer flex flex-col items-center justify-center gap-3 bg-muted/10 hover:bg-muted/20"
                  >
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">Selecciona o arrastra tu archivo CSV</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Compatible con exportaciones de Excel y Google Sheets (máximo 2 MB)
                      </p>
                    </div>
                    <input
                      id={fileInputId}
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={handleFileSelected}
                    />
                    <Button type="button" variant="outline" size="sm" className="mt-2 pointer-events-none">
                      Explorar archivos
                    </Button>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1.5 bg-blue-50/50 dark:bg-blue-950/20 p-3 rounded-md border border-blue-200/50 dark:border-blue-900/40">
                    <p className="font-semibold text-foreground">Reglas de calificación soportadas:</p>
                    <ul className="list-disc list-inside space-y-0.5 text-muted-foreground">
                      <li><strong>Numéricas:</strong> Escala chilena 1.0 a 7.0 (admite coma o punto: 6,5 o 6.5).</li>
                      <li><strong>Conceptuales:</strong> MB, B, S, I, Aprobado, Reprobado.</li>
                      <li><strong>Asistencia:</strong> Ausente (registra inasistencia en la nómina y libro de notas).</li>
                      <li><strong>Sin conversión automática:</strong> Porcentajes o puntajes sobre 7 deben ingresarse convertidos a escala 1–7.</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* STEP 2: MAPPING */}
              {step === "MAPPING" && (
                <div className="space-y-4 py-3">
                  <div className="text-sm">
                    <h3 className="font-semibold text-base text-foreground">Mapeo de Columnas</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Archivo: <span className="font-mono text-foreground">{fileName}</span>
                    </p>
                  </div>

                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted text-xs text-muted-foreground font-medium uppercase">
                        <tr>
                          <th className="p-2.5 text-left">Columna en tu archivo</th>
                          <th className="p-2.5 text-left">Campo destino en PROFE A+</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {headers.map((hdr) => (
                          <tr key={hdr} className="hover:bg-muted/30">
                            <td className="p-2.5 font-mono text-xs">{hdr}</td>
                            <td className="p-2.5">
                              <select
                                value={mapping[hdr] || ""}
                                onChange={(e) =>
                                  handleMappingChange(hdr, (e.target.value as GradeField) || null)
                                }
                                className="w-full text-xs p-1.5 border rounded-md bg-background"
                              >
                                <option value="">-- No importar / Ignorar --</option>
                                {IMPORTABLE_GRADE_FIELDS.map((f) => (
                                  <option key={f.key} value={f.key}>
                                    {f.label} {f.required ? "(Obligatorio)" : ""}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep("UPLOAD")}
                      className="gap-1 text-xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Volver al archivo
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleConfirmMapping}
                      className="gap-1 text-xs"
                    >
                      Continuar a la vista previa <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3: PREVIEW & SELECTION */}
              {step === "PREVIEW" && (
                <div className="space-y-4 py-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-base text-foreground">Vista Previa y Selección de Calificaciones</h3>
                      <p className="text-xs text-muted-foreground">Revisa los estudiantes detectados y las notas antes de registrar.</p>
                    </div>
                  </div>
                  {/* Reimport Warning Banner */}
                  {reimportCount > 0 && (
                    <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-3 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Reimportación de calificaciones existentes detectada</p>
                        <p className="mt-0.5 text-amber-800/90 dark:text-amber-300/90">
                          {reimportCount} {reimportCount === 1 ? "alumno ya tiene" : "alumnos ya tienen"} una calificación o estado registrado en el sistema. Al confirmar, sus notas serán reemplazadas por las del archivo. Revisa las filas marcadas en amarillo.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Summary Metric Badges */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
                    <div className="p-2 rounded border bg-muted/30">
                      <p className="font-bold text-base">{totalCount}</p>
                      <p className="text-muted-foreground text-[10px] uppercase">Total Filas</p>
                    </div>
                    <div className="p-2 rounded border bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400">
                      <p className="font-bold text-base">{validCount}</p>
                      <p className="text-[10px] uppercase">Válidas</p>
                    </div>
                    <div className="p-2 rounded border bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400">
                      <p className="font-bold text-base">{warningCount}</p>
                      <p className="text-[10px] uppercase">Reemplazos</p>
                    </div>
                    <div className="p-2 rounded border bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400">
                      <p className="font-bold text-base">{errorCount + ambiguousCount + notFoundCount}</p>
                      <p className="text-[10px] uppercase">Errores</p>
                    </div>
                    <div className="p-2 rounded border bg-purple-500/10 border-purple-500/30 text-purple-700 dark:text-purple-400">
                      <p className="font-bold text-base">{duplicateCount}</p>
                      <p className="text-[10px] uppercase">Duplicadas</p>
                    </div>
                    <div className="p-2 rounded border bg-primary/10 border-primary/30 text-primary font-medium">
                      <p className="font-bold text-base">{selectedCount}</p>
                      <p className="text-[10px] uppercase">A Importar</p>
                    </div>
                  </div>

                  {/* Controls to select/unselect */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                    <p>
                      Selecciona las filas que deseas registrar. Las filas con duplicados o errores están deshabilitadas.
                    </p>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSelectAll(true)}
                        className="underline hover:text-foreground"
                      >
                        Seleccionar válidas
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => toggleSelectAll(false)}
                        className="underline hover:text-foreground"
                      >
                        Deseleccionar todas
                      </button>
                    </div>
                  </div>

                  {/* Table */}
                  <div className="border rounded-lg overflow-x-auto max-h-[360px]">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/80 sticky top-0 font-medium text-muted-foreground uppercase text-[10px]">
                        <tr>
                          <th className="p-2 text-center w-8">#</th>
                          <th className="p-2 text-left">Alumno Detectado</th>
                          <th className="p-2 text-center">Nota Archivo</th>
                          <th className="p-2 text-center">Nota a Registrar</th>
                          <th className="p-2 text-left">Estado / Incidencia</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {parsedRows.map((r) => {
                          const isClickable = r.status === "VALID" || r.status === "WARNING";
                          return (
                            <tr
                              key={r.rowNumber}
                              className={`transition-colors ${
                                r.selected
                                  ? r.isReimport
                                    ? "bg-amber-50/50 dark:bg-amber-950/20"
                                    : "bg-green-50/40 dark:bg-green-950/10"
                                  : "opacity-60 bg-muted/10"
                              }`}
                            >
                              <td className="p-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={r.selected}
                                  disabled={!isClickable}
                                  onChange={() => toggleRowSelection(r.rowNumber)}
                                  className="rounded border-gray-300 cursor-pointer"
                                />
                              </td>
                              <td className="p-2">
                                {r.matchedStudentName ? (
                                  <div>
                                    <p className="font-medium text-foreground">{r.matchedStudentName}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                      Match: {r.matchMethod === "STUDENT_ID" ? "ID Alumno" : "Nombre exacto"}
                                    </p>
                                  </div>
                                ) : (
                                  <div className="text-red-600 dark:text-red-400">
                                    <p className="font-medium">
                                      {r.rawFirstName || r.rawLastName ? `${r.rawFirstName || ""} ${r.rawLastName || ""}`.trim() : "Sin nombre"}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground font-mono">
                                      {r.rawStudentId ? `ID: ${r.rawStudentId}` : "Sin ID"}
                                    </p>
                                  </div>
                                )}
                              </td>
                              <td className="p-2 text-center font-mono text-foreground font-semibold">
                                {r.rawGrade || "—"}
                              </td>
                              <td className="p-2 text-center">
                                {r.normalizedGradeDisplay ? (
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-bold ${
                                      r.isAbsent
                                        ? "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                                        : "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                                    }`}
                                  >
                                    {r.normalizedGradeDisplay}
                                  </span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="p-2">
                                {r.status === "VALID" && (
                                  <span className="text-green-600 dark:text-green-400 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Lista para registrar
                                  </span>
                                )}
                                {r.status === "WARNING" && (
                                  <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    {r.issues[0]}
                                  </span>
                                )}
                                {r.status === "DUPLICATE" && (
                                  <span className="text-purple-600 dark:text-purple-400 flex items-center gap-1 font-medium">
                                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                                    Duplicada en archivo
                                  </span>
                                )}
                                {r.status === "ERROR" && (
                                  <span className="text-red-600 dark:text-red-400 flex items-center gap-1">
                                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                                    {r.issues.join(", ")}
                                  </span>
                                )}
                                {r.status === "AMBIGUOUS" && (
                                  <span className="text-red-600 dark:text-red-400 flex items-center gap-1">
                                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                                    Múltiples alumnos coinciden
                                  </span>
                                )}
                                {r.status === "NOT_FOUND" && (
                                  <span className="text-red-600 dark:text-red-400 flex items-center gap-1">
                                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                                    No encontrado en la nómina
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep("MAPPING")}
                      disabled={isSubmitting}
                      className="gap-1 text-xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Reconfigurar mapeo
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSubmitting || selectedCount === 0}
                      onClick={handleCommitImport}
                      className="gap-1 text-xs"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Registrando calificaciones...
                        </>
                      ) : (
                        `Confirmar e importar (${selectedCount}) calificaciones`
                      )}
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 4: RESULT */}
              {step === "RESULT" && importResult && (
                <div className="py-8 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-950/50 text-green-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">¡Importación completada con éxito!</h3>
                    <p className="text-sm text-muted-foreground">
                      Se han registrado y actualizado <strong>{importResult.importedCount}</strong> calificaciones en la evaluación y en el libro de notas.
                    </p>
                  </div>
                  <DialogFooter className="sm:justify-center pt-4">
                    <Button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.refresh();
                      }}
                      className="text-xs"
                    >
                      Cerrar y ver resultados
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
