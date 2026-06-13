"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { saveDocument } from "@/app/actions/documents";
import { runReportAgent } from "@/app/actions/report";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";

import { Course, Student, DOC_TYPES } from "./types";
import { WizardStep1 } from "./wizard-step-1";
import { WizardStep2 } from "./wizard-step-2";
import { WizardStep3 } from "./wizard-step-3";
import { WizardStep5 } from "./wizard-step-5";

interface ReportWizardProps {
  courses: Course[];
}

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
    if (!courseId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStudents([]);
      setStudentId("");
      return;
    }
    async function fetchStudents() {
      setLoadingStudents(true);
      try {
        const res = await fetch(`/api/students?courseId=${courseId}`);
        const data = await res.json();
        setStudents(data || []);
      } catch {
        setStudents([]);
      } finally {
        setLoadingStudents(false);
      }
    }
    fetchStudents();
  }, [courseId]);

  async function doGenerate() {
    const newThreadId = `report-${Date.now()}`;
    setThreadId(newThreadId);
    setLoading(true);
    setAgentLogs([]);
    setDraftBody("");
    setAwaitingApproval(false);
    setStep(3);

    try {
      const stream = await runReportAgent(newThreadId, {
        courseId,
        studentId: studentId || null,
        docType,
        context,
      }, undefined, selectedMode);

      for await (const event of stream) {
        if (event.error) {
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
        }
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        setStep(2);
        return;
      }
      const eMsg = e instanceof Error ? e.message : "";
      const msg = eMsg.includes("429")
        ? "Cuota de IA agotada. Intenta en unos minutos."
        : (eMsg || "Error de conexión al generar el informe.");
      toast.error(msg);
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

    try {
      const stream = await runReportAgent(threadId, {}, approve ? "" : humanFeedback);

      for await (const event of stream) {
        if (event.error) {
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

  function handleExportPDF() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("No se pudo abrir la ventana de impresión. Permite las ventanas emergentes.");
      return;
    }
    const selectedCourse = courses.find(c => c.id === courseId);
    const selectedStudent = students.find(s => s.id === studentId);
    const docLabel = DOC_TYPES.find(d => d.value === docType)?.label || "Informe";

    printWindow.document.write(`
      <!DOCTYPE html>
      <html><head>
        <title>${docLabel} - Profe A+</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap');
          body { font-family: 'Inter', sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; color: #1a1a1a; line-height: 1.8; }
          .header { border-bottom: 2px solid #2563eb; margin-bottom: 24px; padding-bottom: 12px; }
          .header h1 { font-size: 18px; color: #2563eb; margin: 0; }
          .header p { font-size: 12px; color: #666; margin: 4px 0 0 0; }
          .content { font-size: 14px; white-space: pre-wrap; }
          .footer { margin-top: 40px; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 11px; color: #999; text-align: center; }
        </style>
      </head><body>
        <div class="header">
          <h1>${docLabel}</h1>
          <p>Curso: ${selectedCourse?.name || ""} ${selectedCourse?.level ? `(${selectedCourse.level})` : ""}</p>
          ${selectedStudent ? `<p>Alumno: ${selectedStudent.first_name} ${selectedStudent.last_name}</p>` : ""}
          <p>Fecha: ${new Date().toLocaleDateString("es-CL")}</p>
        </div>
        <div class="content">${editedReport}</div>
        <div class="footer">Generado con Profe A+</div>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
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

  return (
    <>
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

      {step === 1 && (
        <WizardStep1
          courses={courses}
          students={students}
          courseId={courseId}
          setCourseId={setCourseId}
          studentId={studentId}
          setStudentId={setStudentId}
          docType={docType}
          setDocType={setDocType}
          loadingStudents={loadingStudents}
          onNext={() => setStep(2)}
          authDialog={authDialog}
        />
      )}

      {step === 2 && (
        <WizardStep2
          context={context}
          setContext={setContext}
          selectedMode={selectedMode}
          setSelectedMode={setSelectedMode}
          estimateData={estimateData}
          setEstimateData={setEstimateData}
          confirmBeforeGenerate={confirmBeforeGenerate}
          setConfirmBeforeGenerate={setConfirmBeforeGenerate}
          onBack={() => setStep(1)}
          onGenerate={handleGenerate}
          loading={loading}
          authDialog={authDialog}
        />
      )}

      {step === 3 && (
        <WizardStep3
          agentLogs={agentLogs}
          loading={loading}
          awaitingApproval={awaitingApproval}
          draftBody={draftBody}
          humanFeedback={humanFeedback}
          setHumanFeedback={setHumanFeedback}
          onSubmitFeedback={handleSubmitFeedback}
          authDialog={authDialog}
        />
      )}

      {step === 5 && (
        <WizardStep5
          editedReport={editedReport}
          setEditedReport={setEditedReport}
          generatedReport={generatedReport}
          saving={saving}
          onReset={handleReset}
          onCopy={handleCopy}
          onExportPDF={handleExportPDF}
          onSave={handleSave}
          authDialog={authDialog}
        />
      )}
    </>
  );
}
