"use client";

import { useState, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Upload, Download, FileText, CheckCircle2, AlertTriangle, XCircle, Copy, ArrowRight, ArrowLeft, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import {
  parseStudentCsv,
  applyMappingToRows,
  generateStudentCsvTemplate,
  IMPORTABLE_FIELDS,
  type StudentImportField,
  type ColumnMapping,
  type ParsedStudentRow,
} from "@/lib/csv/student-csv-parser";
import { importStudentsBulk, getCourseRosterForImport, type ExistingStudentRosterItem } from "@/app/actions/bulk-students";

interface Props {
  courseId?: string;
  courseName?: string;
  courses?: Array<{ id: string; name: string }>;
  existingStudents?: { id: string; first_name: string; last_name: string | null; guardian_phone?: string | null }[];
  trigger?: React.ReactElement;
}

type Step = "UPLOAD" | "MAPPING" | "PREVIEW" | "RESULT";

export function BulkStudentImportModal({ courseId, courseName, courses, existingStudents = [], trigger }: Props) {
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("UPLOAD");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courseId || courses?.[0]?.id || "");
  const activeCourseId = courseId || selectedCourseId;
  const activeCourseName = courseName || courses?.find((c) => c.id === activeCourseId)?.name || "";

  // State for CSV processing
  const [fileName, setFileName] = useState<string>("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [currentRoster, setCurrentRoster] = useState<ExistingStudentRosterItem[]>(
    existingStudents.map((s) => ({ ...s, guardian_phone: s.guardian_phone ?? null }))
  );

  // Results state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quotaInfo, setQuotaInfo] = useState<{
    currentStudents: number;
    maxAllowed: number | null;
    isUnlimited: boolean;
  } | null>(null);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    duplicateCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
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
      // Fetch fresh roster for duplicate detection and quota preflight
      if (activeCourseId) {
        try {
          const rosterRes = await getCourseRosterForImport(activeCourseId);
          if (rosterRes.success) {
            if (rosterRes.students) {
              setCurrentRoster(rosterRes.students);
            }
            if (rosterRes.quota) {
              setQuotaInfo(rosterRes.quota);
            }
          }
        } catch {
          // Fallback to prop
        }
      }
    }
  }

  function resetState() {
    setStep("UPLOAD");
    setFileName("");
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setParsedRows([]);
    setImportResult(null);
    setIsSubmitting(false);
  }

  // Step 1: Download standard template
  function handleDownloadTemplate() {
    const csvData = generateStudentCsvTemplate();
    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "plantilla_alumnos_profea.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Plantilla CSV descargada");
  }

  // Step 1: Handle File Selection
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Por favor selecciona un archivo con extensión .csv");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("El archivo excede el tamaño máximo permitido de 2 MB.");
      return;
    }

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text || !text.trim()) {
        toast.error("El archivo seleccionado está vacío.");
        return;
      }

      const parsed = parseStudentCsv(text);

      if (parsed.errors.length > 0) {
        toast.error(parsed.errors[0]);
        return;
      }

      setHeaders(parsed.headers);
      setRawRows(parsed.rawRows);
      setMapping(parsed.suggestedMapping);
      setStep("MAPPING");
    };

    reader.onerror = () => {
      toast.error("Error al leer el archivo CSV.");
    };

    reader.readAsText(file, "UTF-8");
  }

  // Step 2: Mapping Change
  function handleMappingChange(csvHeader: string, targetField: StudentImportField | "ignore") {
    setMapping((prev) => ({
      ...prev,
      [csvHeader]: targetField === "ignore" ? null : targetField,
    }));
  }

  // Check if mapping has errors (duplicate target assignment or missing first_name)
  function getMappingValidationErrors(): string[] {
    const errors: string[] = [];
    const assigned = new Map<StudentImportField, string[]>();

    Object.entries(mapping).forEach(([header, field]) => {
      if (field) {
        const list = assigned.get(field) || [];
        list.push(header);
        assigned.set(field, list);
      }
    });

    if (!assigned.has("first_name") || (assigned.get("first_name")?.length || 0) === 0) {
      errors.push("Debes asignar una columna al campo obligatorio 'Nombres'.");
    }

    assigned.forEach((cols, field) => {
      if (cols.length > 1) {
        const fieldInfo = IMPORTABLE_FIELDS.find((f) => f.key === field);
        errors.push(`El campo '${fieldInfo?.label}' está asignado a múltiples columnas: ${cols.join(", ")}.`);
      }
    });

    return errors;
  }

  // Proceed from Mapping to Preview
  function handleProceedToPreview() {
    const errors = getMappingValidationErrors();
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }

    const rows = applyMappingToRows(headers, rawRows, mapping, currentRoster);
    setParsedRows(rows);
    setStep("PREVIEW");
  }

  // Step 3: Row Toggle
  function handleToggleRow(index: number) {
    setParsedRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, selected: !r.selected } : r))
    );
  }

  function handleToggleAll(selected: boolean) {
    setParsedRows((prev) =>
      prev.map((r) => (r.status === "ERROR" ? r : { ...r, selected }))
    );
  }

  // Compute summary metrics for preview
  const totalRows = parsedRows.length;
  const validRows = parsedRows.filter((r) => r.status === "VALID").length;
  const warningRows = parsedRows.filter((r) => r.status === "WARNING").length;
  const errorRows = parsedRows.filter((r) => r.status === "ERROR").length;
  const duplicateRows = parsedRows.filter((r) => r.status === "DUPLICATE").length;
  const selectedRows = parsedRows.filter((r) => r.selected);
  const selectedCount = selectedRows.length;

  const isOverQuota =
    quotaInfo && !quotaInfo.isUnlimited && quotaInfo.maxAllowed !== null
      ? quotaInfo.currentStudents + selectedCount > quotaInfo.maxAllowed
      : false;

  // Step 4: Commit Bulk Import
  async function handleCommitImport() {
    if (selectedCount === 0) {
      toast.error("No hay alumnos seleccionados para importar.");
      return;
    }

    if (isOverQuota) {
      toast.error(
        `Tu plan permite hasta ${quotaInfo?.maxAllowed} alumnos. Con los ${selectedCount} seleccionados excederías la cuota.`
      );
      return;
    }

    setIsSubmitting(true);

    const payload = selectedRows.map((r) => ({
      first_name: r.first_name,
      last_name: r.last_name,
      notes: r.notes,
      guardian_name: r.guardian_name,
      guardian_phone: r.guardian_phone,
      guardian_relationship: r.guardian_relationship,
    }));

    if (!activeCourseId) {
      toast.error("Debes seleccionar un curso para importar los alumnos.");
      return;
    }

    try {
      const res = await importStudentsBulk(activeCourseId, payload);

      if (!res.success || res.error) {
        toast.error(res.error || "Error al importar alumnos.");
        setIsSubmitting(false);
        return;
      }

      setImportResult({
        importedCount: res.importedCount,
        skippedCount: totalRows - selectedCount,
        duplicateCount: duplicateRows,
      });

      toast.success(`${res.importedCount} alumnos importados exitosamente`);
      setStep("RESULT");
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Ocurrió un error inesperado al importar la nómina.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const mappingErrors = getMappingValidationErrors();

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="importar nómina de alumnos"
      />

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger render={
          trigger ?? (
            <Button variant="outline" className="gap-2 border-primary/20 hover:border-primary/50 text-foreground">
              <Upload className="w-4 h-4 text-primary" />
              Importar alumnos
            </Button>
          )
        } />

        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
          <DialogHeader className="shrink-0 pb-2">
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Upload className="w-5 h-5 text-primary" />
              Importar Nómina de Alumnos {activeCourseName ? `• ${activeCourseName}` : ""}
            </DialogTitle>
            <DialogDescription>
              Carga masivamente tu lista de estudiantes desde un archivo CSV compatible con Excel y Google Sheets.
            </DialogDescription>
          </DialogHeader>

          {/* Stepper Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-y-2 px-2 py-3 border-y text-xs font-medium text-muted-foreground shrink-0 my-2">
            <div className={`flex items-center gap-1.5 ${step === "UPLOAD" ? "text-primary font-semibold" : ""}`}>
              <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[11px]">1</span>
              Archivo CSV
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
            <div className={`flex items-center gap-1.5 ${step === "MAPPING" ? "text-primary font-semibold" : ""}`}>
              <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[11px]">2</span>
              Mapeo de Columnas
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
            <div className={`flex items-center gap-1.5 ${step === "PREVIEW" ? "text-primary font-semibold" : ""}`}>
              <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[11px]">3</span>
              Vista Previa y Selección
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
            <div className={`flex items-center gap-1.5 ${step === "RESULT" ? "text-primary font-semibold" : ""}`}>
              <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[11px]">4</span>
              Confirmación
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto py-2 pr-1">
            {/* STEP 1: UPLOAD */}
            {step === "UPLOAD" && (
              <div className="space-y-6 py-4">
                {!courseId && courses && courses.length > 0 && (
                  <div className="space-y-1.5 p-3 rounded-lg border bg-muted/40">
                    <label htmlFor="bulk-import-course-selector" className="text-xs font-semibold text-foreground">
                      Curso de destino:
                    </label>
                    <select
                      id="bulk-import-course-selector"
                      value={selectedCourseId}
                      onChange={async (e) => {
                        const newCourseId = e.target.value;
                        setSelectedCourseId(newCourseId);
                        try {
                          const rosterRes = await getCourseRosterForImport(newCourseId);
                          if (rosterRes.success) {
                            if (rosterRes.students) setCurrentRoster(rosterRes.students);
                            if (rosterRes.quota) setQuotaInfo(rosterRes.quota);
                          }
                        } catch {
                          // ignore
                        }
                      }}
                      className="w-full border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-primary/30 hover:border-primary/60 bg-muted/20 hover:bg-muted/40 rounded-xl p-10 text-center cursor-pointer transition-all flex flex-col items-center justify-center group"
                >
                  <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                    <Upload className="w-7 h-7 text-primary" />
                  </div>
                  <h4 className="text-base font-semibold text-foreground mb-1">
                    Selecciona o arrastra tu archivo CSV
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-md">
                    CSV (.csv) — puedes exportarlo desde Excel o Google Sheets. Delimitadores coma (,) o punto y coma (;) soportados automáticamente.
                  </p>
                  <input
                    id={fileInputId}
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <Button variant="outline" size="sm" className="mt-5 pointer-events-none">
                    Explorar archivos
                  </Button>
                </div>

                <div className="flex items-center justify-between p-4 rounded-lg bg-card border">
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium text-foreground">¿No tienes un archivo preparado?</p>
                      <p className="text-xs text-muted-foreground">Descarga nuestra plantilla oficial con los campos recomendados.</p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={handleDownloadTemplate} className="gap-2">
                    <Download className="w-4 h-4" />
                    Descargar plantilla CSV
                  </Button>
                </div>

                <div className="text-[11px] text-muted-foreground bg-muted/30 p-3 rounded-lg border border-border/40 space-y-1">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                    Privacidad y Ley 21.719:
                  </p>
                  <p>
                    Los datos se procesan en memoria en tu navegador. Puedes incluir nombre de pila e inicial del apellido para minimizar la exposición de identidad de los menores de edad. Los contactos familiares importados quedarán en estado pendiente de consentimiento hasta su confirmación.
                  </p>
                </div>
              </div>
            )}

            {/* STEP 2: COLUMN MAPPING */}
            {step === "MAPPING" && (
              <div className="space-y-4 py-2">
                <div className="flex items-center justify-between bg-muted/40 p-3 rounded-lg border">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium text-foreground">{fileName}</span>
                    <span className="text-xs text-muted-foreground">({rawRows.length} filas detectadas)</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setStep("UPLOAD")} className="text-xs">
                    Cambiar archivo
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground">
                  Confirma o ajusta la correspondencia entre las columnas de tu archivo y los campos de Profe A+:
                </p>

                <div className="border rounded-lg divide-y bg-card">
                  {headers.map((header) => {
                    const currentField = mapping[header] ?? "ignore";
                    return (
                      <div key={header} className="p-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-foreground truncate">{header}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            Ejemplo: {rawRows[0]?.[headers.indexOf(header)] || "(vacío)"}
                          </p>
                        </div>
                        <div className="w-64 shrink-0">
                          <select
                            value={currentField}
                            onChange={(e) => handleMappingChange(header, e.target.value as StudentImportField | "ignore")}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <option value="ignore">— No importar esta columna —</option>
                            {IMPORTABLE_FIELDS.map((field) => (
                              <option key={field.key} value={field.key}>
                                {field.label} {field.required ? "(Obligatorio)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {mappingErrors.length > 0 && (
                  <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>{mappingErrors[0]}</div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: PREVIEW & SELECTION TABLE */}
            {step === "PREVIEW" && (
              <div className="space-y-4 py-2">
                {/* Metrics Badges */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-center text-xs">
                  <div className="bg-muted/50 p-2 rounded border">
                    <p className="text-muted-foreground">Total</p>
                    <p className="text-base font-bold text-foreground">{totalRows}</p>
                  </div>
                  <div className="bg-emerald-50 dark:bg-emerald-950/20 p-2 rounded border border-emerald-200 dark:border-emerald-900">
                    <p className="text-emerald-700 dark:text-emerald-400">Válidas</p>
                    <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">{validRows}</p>
                  </div>
                  <div className="bg-amber-50 dark:bg-amber-950/20 p-2 rounded border border-amber-200 dark:border-amber-900">
                    <p className="text-amber-700 dark:text-amber-400">Advertencias</p>
                    <p className="text-base font-bold text-amber-700 dark:text-amber-400">{warningRows}</p>
                  </div>
                  <div className="bg-rose-50 dark:bg-rose-950/20 p-2 rounded border border-rose-200 dark:border-rose-900">
                    <p className="text-rose-700 dark:text-rose-400">Inválidas</p>
                    <p className="text-base font-bold text-rose-700 dark:text-rose-400">{errorRows}</p>
                  </div>
                  <div className="bg-orange-50 dark:bg-orange-950/20 p-2 rounded border border-orange-200 dark:border-orange-900">
                    <p className="text-orange-700 dark:text-orange-400">Duplicados</p>
                    <p className="text-base font-bold text-orange-700 dark:text-orange-400">{duplicateRows}</p>
                  </div>
                  <div className="bg-primary/10 p-2 rounded border border-primary/20">
                    <p className="text-primary font-medium">Seleccionadas</p>
                    <p className="text-base font-bold text-primary">{selectedCount}</p>
                  </div>
                </div>

                {/* Quota Preflight Warning Banner */}
                {isOverQuota && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-600 dark:text-amber-400 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Límite de plan excedido:</span> Tu plan permite hasta{" "}
                      {quotaInfo?.maxAllowed} alumnos (actualmente tienes {quotaInfo?.currentStudents}). Con los{" "}
                      {selectedCount} seleccionados tendrías {(quotaInfo?.currentStudents || 0) + selectedCount}.
                      Reduce la selección para continuar.
                    </div>
                  </div>
                )}

                {/* Interactive Table with horizontal scroll */}
                <div className="border rounded-lg overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/70 text-muted-foreground uppercase text-[10px] tracking-wider sticky top-0 border-b z-10">
                      <tr>
                        <th className="p-2.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={selectedCount > 0 && selectedCount === (totalRows - errorRows)}
                            onChange={(e) => handleToggleAll(e.target.checked)}
                            className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5"
                          />
                        </th>
                        <th className="p-2.5 w-12 text-center">#</th>
                        <th className="p-2.5">Nombres</th>
                        <th className="p-2.5">Apellidos</th>
                        <th className="p-2.5">Apoderado</th>
                        <th className="p-2.5">Teléfono</th>
                        <th className="p-2.5">Estado</th>
                        <th className="p-2.5">Observación / Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {parsedRows.map((row, idx) => {
                        const isError = row.status === "ERROR";
                        const isWarning = row.status === "WARNING";
                        const isDuplicate = row.status === "DUPLICATE";

                        return (
                          <tr
                            key={idx}
                            className={`hover:bg-muted/30 transition-colors ${
                              !row.selected ? "opacity-50 bg-muted/10" : ""
                            }`}
                          >
                            <td className="p-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={row.selected}
                                disabled={isError}
                                onChange={() => handleToggleRow(idx)}
                                className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5 disabled:opacity-30"
                              />
                            </td>
                            <td className="p-2.5 text-center text-muted-foreground">{row.rowNumber}</td>
                            <td className="p-2.5 font-medium text-foreground">{row.first_name || "—"}</td>
                            <td className="p-2.5 text-muted-foreground">{row.last_name || "—"}</td>
                            <td className="p-2.5 text-muted-foreground">{row.guardian_name || "—"}</td>
                            <td className="p-2.5 font-mono text-[11px] text-muted-foreground">
                              {row.guardian_phone_formatted || row.guardian_phone || "—"}
                            </td>
                            <td className="p-2.5">
                              {row.status === "VALID" && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded">
                                  <CheckCircle2 className="w-3 h-3" /> Válida
                                </span>
                              )}
                              {isWarning && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                                  <AlertTriangle className="w-3 h-3" /> Advertencia
                                </span>
                              )}
                              {isError && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded">
                                  <XCircle className="w-3 h-3" /> Error
                                </span>
                              )}
                              {isDuplicate && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 px-2 py-0.5 rounded">
                                  <Copy className="w-3 h-3" /> Duplicado
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-[11px] text-muted-foreground max-w-xs truncate" title={row.issues.join("; ")}>
                              {row.issues.length > 0 ? row.issues[0] : row.notes || "Listo para importar"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* STEP 4: RESULT */}
            {step === "RESULT" && importResult && (
              <div className="space-y-6 py-8 text-center flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center mb-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-foreground">¡Importación completada con éxito!</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Los alumnos han sido agregados a la nómina del curso.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 max-w-md w-full text-center">
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">Importados</p>
                    <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{importResult.importedCount}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40 border">
                    <p className="text-xs text-muted-foreground">Omitidos</p>
                    <p className="text-xl font-bold text-foreground">{importResult.skippedCount}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900">
                    <p className="text-xs text-orange-700 dark:text-orange-400">Duplicados</p>
                    <p className="text-xl font-bold text-orange-700 dark:text-orange-400">{importResult.duplicateCount}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <DialogFooter className="-mx-6 -mb-6 w-auto shrink-0 pt-3 border-t flex items-center justify-between sm:justify-between">
            {step === "UPLOAD" && (
              <>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <div />
              </>
            )}

            {step === "MAPPING" && (
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    Cancelar
                  </Button>
                  <Button variant="outline" onClick={() => setStep("UPLOAD")} className="gap-1.5">
                    <ArrowLeft className="w-4 h-4" /> Atrás
                  </Button>
                </div>
                <Button onClick={handleProceedToPreview} disabled={mappingErrors.length > 0} className="gap-1.5">
                  Continuar a vista previa <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            )}

            {step === "PREVIEW" && (
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>
                    Cancelar
                  </Button>
                  <Button variant="outline" onClick={() => setStep("MAPPING")} disabled={isSubmitting} className="gap-1.5">
                    <ArrowLeft className="w-4 h-4" /> Cambiar mapeo
                  </Button>
                </div>
                <Button
                  onClick={handleCommitImport}
                  disabled={isSubmitting || selectedCount === 0 || isOverQuota}
                  className="gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Importando...
                    </>
                  ) : (
                    <>
                      <Users className="w-4 h-4" />
                      Importar {selectedCount} {selectedCount === 1 ? "alumno" : "alumnos"}
                    </>
                  )}
                </Button>
              </div>
            )}

            {step === "RESULT" && (
              <div className="w-full flex justify-end">
                <Button onClick={() => setOpen(false)}>
                  Listo
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
