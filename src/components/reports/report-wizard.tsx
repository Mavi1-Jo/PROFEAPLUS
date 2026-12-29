"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Sparkles, Save, FileDown, Copy, Bot, CheckCircle } from "lucide-react";
import { saveDocument } from "@/app/actions/documents";
import { runReportAgent } from "@/app/actions/report";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";

interface Course {
  id: string;
  name: string;
  level: string | null;
}

interface Student {
  id: string;
  first_name: string;
  last_name: string;
}

interface ReportWizardProps {
  courses: Course[];
}

const DOC_TYPES = [
  { value: "informe_semestral", label: "Informe Semestral" },
  { value: "informe_conductual", label: "Informe Conductual" },
  { value: "informe_progreso", label: "Informe de Progreso" },
  { value: "informe_personalidad", label: "Informe de Personalidad" },
  { value: "otro", label: "Otro Informe" },
];

export function ReportWizard({ courses }: ReportWizardProps) {
  const [step, setStep] = useState(1);
  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [docType, setDocType] = useState("informe_semestral");
  const [context, setContext] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [generatedReport, setGeneratedReport] = useState("");
  const [editedReport, setEditedReport] = useState("");
  const [saving, setSaving] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);
  const feedbackIdempotencyKeyRef = useRef<string | null>(null);
  const lastFeedbackPayloadRef = useRef<string | null>(null);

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

  // Multi-agent state
  const [threadId, setThreadId] = useState("");
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [draftBody, setDraftBody] = useState("");
  const [humanFeedback, setHumanFeedback] = useState("");
  const [awaitingApproval, setAwaitingApproval] = useState(false);

  // Credits mode state
  const [selectedMode, setSelectedMode] = useState<CreditMode>("standard");
  const [estimateData, setEstimateData] = useState<Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null>(null);

  // Credits confirmation preference
  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

  // Credits confirmation state
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);

  useEffect(() => {
    // PROFEA-277: al cambiar de curso no se arrastra el alumno ni la lista del anterior.
    setStudents([]);
    setStudentId("");
    if (!courseId) {
      setLoadingStudents(false);
      return;
    }
    let cancelled = false;
    async function fetchStudents() {
      setLoadingStudents(true);
      try {
        const res = await fetch(`/api/students?courseId=${courseId}`);
        const data = await res.json();
        if (cancelled) return;
        setStudents(data || []);
      } catch {
        if (!cancelled) setStudents([]);
      } finally {
        if (!cancelled) setLoadingStudents(false);
      }
    }
    fetchStudents();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  async function doGenerate() {
    const newThreadId = `report-${Date.now()}`;
    setThreadId(newThreadId);
    setLoading(true);
    setAgentLogs([]);
    setDraftBody("");
    setAwaitingApproval(false);
    setStep(3);

    const currentPayload = JSON.stringify({ courseId, studentId, docType, context, selectedMode });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const stream = await runReportAgent(newThreadId, {
        courseId,
        studentId: studentId || null,
        docType,
        context,
      }, undefined, selectedMode, { idempotencyKey: currentKey });

      for await (const event of stream) {
        if (event.error) {
          // PROFEA-955: el servidor ya envia el aviso redactado para el profesor.
          toast.error(event.error);
          setStep(2);
          break;
        }
        if (event.step) {
          setAgentLogs((prev) => [...prev, event.step]);
        }
        if (event.draft?.body) {
          setDraftBody(event.draft.body);
        }
        if (event.status === "requires_human_approval") {
          setAwaitingApproval(true);
        }
        if (event.status === "completed") {
          setGeneratedReport(event.draft?.body || "");
          setEditedReport(event.draft?.body || "");
          setStep(5);
          toast.success("¡Informe generado exitosamente!");
          idempotencyKeyRef.current = null;
          lastPayloadRef.current = null;
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        setStep(2);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(e));
      setStep(2);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!requireAuth()) return;
    if (!courseId || !docType) {
      toast.error("Selecciona un curso y tipo de informe.");
      return;
    }

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("generate_report_full");
      if (estimateResult.ok && confirmBeforeGenerate) {
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
      // Credits UI off, legacy mode, or engine unavailable → generate directly
    } catch {
      // Estimate fetch failed unexpectedly → generate directly
    }

    await doGenerate();
  }

  async function handleConfirm() {
    setConfirmationOpen(false);
    await doGenerate();
  }

  async function handleSubmitFeedback(approve: boolean) {
    if (!requireAuth()) return;
    setLoading(true);
    setAwaitingApproval(false);
    setAgentLogs((prev) => [...prev, approve ? "✅ Profesor aprobó el borrador." : "⚙️ Enviando correcciones..."]);

    const currentFeedbackPayload = JSON.stringify({ threadId, approve, humanFeedback });
    if (!feedbackIdempotencyKeyRef.current || lastFeedbackPayloadRef.current !== currentFeedbackPayload) {
      feedbackIdempotencyKeyRef.current = crypto.randomUUID();
      lastFeedbackPayloadRef.current = currentFeedbackPayload;
    }
    const feedbackKey = feedbackIdempotencyKeyRef.current;

    try {
      const stream = await runReportAgent(threadId, {}, approve ? "" : humanFeedback, undefined, { idempotencyKey: feedbackKey });

      for await (const event of stream) {
        if (event.error) {
          // PROFEA-955: el servidor ya envia el aviso redactado para el profesor.
          toast.error(event.error);
          break;
        }
        if (event.step) {
          setAgentLogs((prev) => [...prev, event.step]);
        }
        if (event.draft?.body) {
          setDraftBody(event.draft.body);
        }
        if (event.status === "completed") {
          setGeneratedReport(event.draft?.body || "");
          setEditedReport(event.draft?.body || "");
          setStep(5);
          toast.success("¡Informe finalizado!");
          idempotencyKeyRef.current = null;
          lastPayloadRef.current = null;
          feedbackIdempotencyKeyRef.current = null;
          lastFeedbackPayloadRef.current = null;
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al procesar el feedback.");
    } finally {
      setLoading(false);
      setHumanFeedback("");
    }
  }

  async function handleSave() {
    if (!requireAuth()) return;
    setSaving(true);
    try {
      await saveDocument({
        courseId,
        studentId: studentId || null,
        docType,
        outputText: editedReport,
      });
      toast.success("Informe guardado en tu historial.");
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al guardar el informe.");
    } finally {
      setSaving(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(editedReport);
    toast.success("Texto copiado al portapapeles.");
  }

  async function handleExportPDF() {
    const selectedCourse = courses.find((c) => c.id === courseId);
    const selectedStudent = students.find((s) => s.id === studentId);
    const docLabel = DOC_TYPES.find((d) => d.value === docType)?.label || "Informe";

    try {
      const { buildReportPdfBuffer } = await import("@/lib/report-pdf");
      const { sanitizeFilename } = await import("@/lib/export/document-export");

      const pdfBuffer = await buildReportPdfBuffer({
        title: docLabel,
        reportType: docType,
        content: editedReport,
        createdAt: new Date().toISOString(),
        courseName: selectedCourse
          ? `${selectedCourse.name}${selectedCourse.level ? ` (${selectedCourse.level})` : ""}`
          : null,
        studentName: selectedStudent
          ? `${selectedStudent.first_name} ${selectedStudent.last_name}`
          : null,
      });

      const blob = new Blob([new Uint8Array(pdfBuffer)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${sanitizeFilename(docLabel)}_ProfeA_Plus.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("PDF generado y descargado correctamente.");
    } catch {
      toast.error("No se pudo generar el archivo PDF.");
    }
  }

  function handleReset() {
    setStep(1);
    setGeneratedReport("");
    setEditedReport("");
    setAgentLogs([]);
    setDraftBody("");
    setHumanFeedback("");
    setAwaitingApproval(false);
    setThreadId("");
    setConfirmationOpen(false);
    setPendingEstimate(null);
  }

  const authDialog = (
    <AuthRequiredDialog
      open={authDialogOpen}
      onOpenChange={setAuthDialogOpen}
      featureName="generador de informes con IA"
    />
  );

  // --- STEP 1: Select course, student, type ---
  if (step === 1) {
    return (
      <>
        {authDialog}
        <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 1: Selecciona el Contexto</CardTitle>
          <CardDescription>Elige el curso, alumno (opcional) y tipo de informe para generar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="course">Curso</Label>
            <select
              id="course"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">-- Selecciona un curso --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.level ? `(${c.level})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="student">Alumno (Opcional)</Label>
            <select
              id="student"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={!courseId || loadingStudents}
            >
              <option value="">-- Informe General de Curso --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.last_name}, {s.first_name}
                </option>
              ))}
            </select>
            {loadingStudents && <p className="text-xs text-muted-foreground">Cargando alumnos...</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="docType">Tipo de Informe</Label>
            <select
              id="docType"
              className="w-full border border-border rounded-md px-3 py-2 text-sm bg-card focus:ring-2 focus:ring-primary outline-none"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {DOC_TYPES.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </div>
        </CardContent>
        <CardFooter className="flex justify-end">
          <Button type="button" onClick={() => setStep(2)} disabled={!courseId}>
            Siguiente
          </Button>
        </CardFooter>
      </Card>
      </>
    );
  }

  // --- STEP 2: Add context and generate ---
  if (step === 2) {
    return (
      <>
        {authDialog}
        <AiCreditConfirmationDialog
          open={confirmationOpen}
          onOpenChange={setConfirmationOpen}
          title="Generar informe de estudiante"
          description="La IA preparará un informe con evidencia y sugerencias. Revisa el consumo estimado antes de continuar."
          estimate={pendingEstimate}
          selectedMode={selectedMode}
          onConfirm={handleConfirm}
          loading={loading}
          onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
        />
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 2: Contexto Adicional</CardTitle>
          <CardDescription>
            Agrega instrucciones o contexto extra para guiar la redacción del informe (opcional).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SafeModeNotice variant="yellow" compact={true} className="mb-4" />
          <p className="text-sm text-muted-foreground">
            La IA no ve las notas ni la asistencia. El borrador usa lo que escribas aquí y, si elegiste un alumno,
            las observaciones de su ficha. Sin eso, será un texto general.
          </p>
          <Textarea
            placeholder="Ej: El alumno mejoró notablemente en comprensión lectora pero necesita reforzar producción escrita. Lidera actividades grupales."
            className="min-h-[150px] resize-none text-base"
            value={context}
            onChange={(e) => setContext(e.target.value)}
          />
          <AiCreditModeSelector
            selectedMode={selectedMode}
            onModeChange={setSelectedMode}
            hasAhorroMode={estimateData?.hasAhorroMode ?? false}
            hasCompletoMode={estimateData?.hasCompletoMode ?? false}
          />
          <AiCreditEstimateBox
            operationType="generate_report_full"
            mode={selectedMode}
            onEstimateLoaded={setEstimateData}
          />
          <AiCreditConfirmationPreference
            checked={confirmBeforeGenerate}
            onChange={setConfirmBeforeGenerate}
          />
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button type="button" variant="outline" onClick={() => setStep(1)}>Atrás</Button>
          <Button type="button" onClick={handleGenerate} disabled={loading} className="gap-2">
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Verificando...</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Generar Informe</>
            )}
          </Button>
        </CardFooter>
      </Card>
      </>
    );
  }

  // --- STEP 3: Multi-agent progress ---
  if (step === 3) {
    return (
      <>
        {authDialog}
      <Card className="shadow-sm border-blue-200">
        <CardHeader className="bg-blue-50/50 dark:bg-blue-950/30 rounded-t-xl border-b border-blue-100 dark:border-blue-900">
          <CardTitle className="text-blue-700 dark:text-blue-400 flex items-center gap-2">
            <Bot className="w-5 h-5" /> Sistema Multiagente
          </CardTitle>
          <CardDescription className="text-blue-600/80 dark:text-blue-300">
            Los agentes de IA están redactando y revisando tu informe...
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          {/* Progress Logs */}
          <div className="space-y-2 max-h-[200px] overflow-y-auto">
            {agentLogs.map((log, i) => (
              <div key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                <span className="text-foreground">{log}</span>
              </div>
            ))}
            {loading && !awaitingApproval && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Procesando...</span>
              </div>
            )}
          </div>

          {/* Draft Preview */}
          {draftBody && (
            <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase">Borrador actual</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{draftBody}</p>
            </div>
          )}

          {/* HITL: Teacher Feedback */}
          {awaitingApproval && (
            <div className="mt-4 p-4 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800 space-y-3">
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                📋 El borrador está listo para tu revisión
              </p>
              <Textarea
                placeholder="¿Quieres ajustar algo? Escribe tus instrucciones aquí, o aprueba directamente."
                className="min-h-[80px] text-sm"
                value={humanFeedback}
                onChange={(e) => setHumanFeedback(e.target.value)}
              />
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => handleSubmitFeedback(false)}
                  disabled={!humanFeedback.trim() || loading}
                  className="gap-2"
                >
                  ✍️ Enviar Corrección
                </Button>
                <Button
                  onClick={() => handleSubmitFeedback(true)}
                  disabled={loading}
                  className="gap-2"
                >
                  ✅ Aprobar Informe
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      </>
    );
  }

  // --- STEP 5: View, edit, save, export (final) ---
  return (
    <>
      {authDialog}
    <Card className="shadow-sm border-green-200">
      <CardHeader className="bg-green-50/50 dark:bg-green-950/30 rounded-t-xl border-b border-green-100 dark:border-green-900">
        <CardTitle className="text-green-700 dark:text-green-400 flex items-center gap-2">
          <Sparkles className="w-5 h-5" /> Informe Generado
        </CardTitle>
        <CardDescription className="text-green-600/80 dark:text-green-300">
          Puedes editar el texto antes de guardarlo o exportarlo. ¡Siempre tienes la última palabra!
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <Textarea
          className="min-h-[300px] text-base leading-relaxed"
          value={editedReport}
          onChange={(e) => setEditedReport(e.target.value)}
        />
      </CardContent>
      <CardFooter className="flex flex-wrap gap-3 justify-between border-t border-border bg-muted/50 pt-6">
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleReset}>
            Nuevo Informe
          </Button>
          <Button variant="outline" onClick={() => setEditedReport(generatedReport)}>
            Restaurar Original
          </Button>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={handleCopy} className="gap-2">
            <Copy className="w-4 h-4" /> Copiar
          </Button>
          <Button type="button" variant="outline" onClick={handleExportPDF} className="gap-2">
            <FileDown className="w-4 h-4" /> Exportar PDF
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar
          </Button>
        </div>
      </CardFooter>
    </Card>
    </>
  );
}
