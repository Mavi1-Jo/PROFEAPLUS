"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
import { generateInstitutionalDocument, InstitutionalDocumentType } from "@/app/actions/institutional-documents";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { isAuthError } from "@/lib/auth-errors";

interface GenerateInstitutionalDocumentButtonProps {
  courses: { id: string; name: string }[];
}

const DOCUMENT_TYPES: { value: InstitutionalDocumentType; label: string }[] = [
  { value: "utp_report", label: "Informe UTP / Coordinación" },
  { value: "course_report", label: "Informe de Curso" },
  { value: "student_report", label: "Informe Individual" },
  { value: "meeting_minutes", label: "Acta de Reunión" },
  { value: "support_plan", label: "Plan de Apoyo" },
  { value: "alerts_followup", label: "Seguimiento de Alertas" },
  { value: "weekly_institutional_summary", label: "Resumen Institucional" },
  { value: "evaluation_report", label: "Informe de Evaluación" },
  { value: "internal_communication", label: "Comunicación Interna" },
  { value: "custom", label: "Documento Libre" },
];

export function GenerateInstitutionalDocumentButton({ courses }: GenerateInstitutionalDocumentButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Form state
  const [documentType, setDocumentType] = useState<InstitutionalDocumentType | "">("");
  const [courseId, setCourseId] = useState<string>("none");
  const [objective, setObjective] = useState("");
  const [audience, setAudience] = useState("");
  const [additionalContext, setAdditionalContext] = useState("");

  // Credits mode state
  const [selectedMode, setSelectedMode] = useState<CreditMode>("standard");
  const [estimateData, setEstimateData] = useState<Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null>(null);

  // Credits confirmation preference
  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

  // Credits confirmation state
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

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

  function handleOpenChange(newOpen: boolean) {
    if (newOpen && !requireAuth()) return;
    setOpen(newOpen);
  }

  function resetForm() {
    setDocumentType("");
    setCourseId("none");
    setObjective("");
    setAudience("");
    setAdditionalContext("");
    setPendingEstimate(null);
    setSelectedMode("standard");
    setEstimateData(null);
  }

  // ── Core generation ────────────────────────────────────────────────────────

  async function doGenerate() {
    setLoading(true);

    const currentPayload = JSON.stringify({
      documentType,
      courseId: courseId === "none" ? null : courseId,
      studentId: null,
      objective: objective.trim(),
      audience: audience.trim(),
      additionalContext: additionalContext.trim(),
      creditMode: selectedMode,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateInstitutionalDocument({
        documentType: documentType as InstitutionalDocumentType,
        courseId: courseId === "none" ? null : courseId,
        studentId: null,
        objective: objective.trim(),
        audience: audience.trim(),
        additionalContext: additionalContext.trim(),
        creditMode: selectedMode,
        idempotencyKey: currentKey,
      });
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Documento generado con IA exitosamente");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      setOpen(false);
      resetForm();
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
      } else {
        toast.error(err instanceof Error ? err.message : "Error al generar el documento");
      }
    } finally {
      setLoading(false);
    }
  }

  // ── Form submit — try to load estimate first, fallback to direct generation ─

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!documentType) {
      toast.error("Selecciona el tipo de documento");
      return;
    }

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("generate_institutional_document");
      if (estimateResult.ok && confirmBeforeGenerate) {
        // Show credits confirmation dialog
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
      // Credits UI disabled, legacy mode, or engine unavailable → generate directly
    } catch {
      // Estimate fetch failed unexpectedly → generate directly
    }

    await doGenerate();
  }

  // ── Confirmation dialog confirm handler ────────────────────────────────────

  async function handleConfirm() {
    setConfirmationOpen(false);
    await doGenerate();
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar documentos institucionales"
      />

      {/* Credits confirmation dialog */}
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar Documento Institucional Avanzado"
        description="La IA analizará tus datos para crear el documento. Revisa el consumo estimado."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger>
          <div className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2 gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white">
            <Sparkles className="w-4 h-4" />
            Generar con IA
          </div>
        </DialogTrigger>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Generar Documento Institucional Avanzado</DialogTitle>
            <DialogDescription>
              La IA analizará tus cursos, evaluaciones, alertas y resúmenes para redactar un borrador formal.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleGenerate} className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de documento *</Label>
                <Select
                  value={documentType}
                  onValueChange={(val) => setDocumentType(val as InstitutionalDocumentType)}
                  required
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Curso (opcional)</Label>
                <Select value={courseId} onValueChange={(val) => setCourseId(val || "none")}>
                  <SelectTrigger>
                    <SelectValue placeholder="Ninguno" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General / Ninguno</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Objetivo del documento</Label>
              <Input
                placeholder="Ej. Informar sobre rendimiento del 1er Semestre"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Audiencia</Label>
              <Input
                placeholder="Ej. Equipo Directivo, UTP, Apoderados"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Contexto adicional para la IA</Label>
              <Textarea
                placeholder="Agrega instrucciones específicas, puntos críticos a mencionar o requerimientos de formato..."
                value={additionalContext}
                onChange={(e) => setAdditionalContext(e.target.value)}
                rows={3}
              />
            </div>
            
            <SafeModeNotice variant="yellow" compact={true} className="mt-2" />

            <AiCreditModeSelector
              selectedMode={selectedMode}
              onModeChange={setSelectedMode}
              hasAhorroMode={estimateData?.hasAhorroMode ?? false}
              hasCompletoMode={estimateData?.hasCompletoMode ?? false}
            />

            <AiCreditEstimateBox
              operationType="generate_institutional_document"
              mode={selectedMode}
              onEstimateLoaded={setEstimateData}
            />

            <AiCreditConfirmationPreference
              checked={confirmBeforeGenerate}
              onChange={setConfirmBeforeGenerate}
            />

            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading || !documentType}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verificando...
                  </>
                ) : (
                  "Generar Documento"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
