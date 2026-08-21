"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { generateTestPrepQuestions } from "@/app/actions/test-prep";
import type { TestPrepCreditMode } from "@/app/actions/test-prep";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";

const OPERATION_TYPE = "test_prep_generate_document";

interface TestPrepGenerateQuestionsButtonProps {
  documentId: string;
  defaultMode: TestPrepCreditMode;
  hasExistingQuestions: boolean;
}

export function TestPrepGenerateQuestionsButton({
  documentId,
  defaultMode,
  hasExistingQuestions,
}: TestPrepGenerateQuestionsButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [selectedMode, setSelectedMode] = useState<TestPrepCreditMode>(defaultMode);
  const [estimateData, setEstimateData] = useState<Pick<
    AiOperationEstimate,
    "hasAhorroMode" | "hasCompletoMode"
  > | null>(null);
  const { confirmBeforeGenerate, setConfirmBeforeGenerate } =
    useAiCreditConfirmationPreference();
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  async function doGenerate(replace: boolean) {
    setLoading(true);

    const currentPayload = JSON.stringify({
      documentId,
      creditMode: selectedMode,
      replaceExisting: replace,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateTestPrepQuestions(documentId, {
        creditMode: selectedMode,
        replaceExisting: replace,
        idempotencyKey: currentKey,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success(`${result.data.questionsCount} preguntas generadas correctamente.`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch {
      toast.error("No pudimos generar las preguntas. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    // If already has questions, ask for replace confirmation first
    if (hasExistingQuestions) {
      setReplaceConfirmOpen(true);
      return;
    }
    await proceedWithCreditConfirmation(false);
  }

  async function proceedWithCreditConfirmation(replace: boolean) {
    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi(OPERATION_TYPE);
      if (estimateResult.ok && confirmBeforeGenerate) {
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
    } catch {
      // Estimate fetch failed → generate directly
    }
    await doGenerate(replace);
  }

  function handleReplaceConfirm() {
    setReplaceConfirmOpen(false);
    void proceedWithCreditConfirmation(true);
  }

  async function handleCreditConfirm() {
    setConfirmationOpen(false);
    await doGenerate(hasExistingQuestions);
  }

  return (
    <>
      {/* Replace confirmation dialog */}
      {replaceConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-background border rounded-xl shadow-lg p-5 max-w-sm w-full mx-4 space-y-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Este material ya tiene preguntas</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Regenerar reemplazará las preguntas actuales y no podrá deshacerse.
                </p>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReplaceConfirmOpen(false)}
                disabled={loading}
              >
                Cancelar
              </Button>
              <Button size="sm" onClick={handleReplaceConfirm} disabled={loading}>
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}
                Sí, regenerar
              </Button>
            </div>
          </div>
        </div>
      )}

      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar preguntas finales"
        description="Profe A+ generará las preguntas del material con respuestas explicadas, siguiendo la estructura aprobada. Podrás editar manualmente sin costo adicional."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleCreditConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="space-y-3">
        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={(m) => setSelectedMode(m as TestPrepCreditMode)}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />

        <AiCreditEstimateBox
          operationType={OPERATION_TYPE}
          mode={selectedMode}
          onEstimateLoaded={setEstimateData}
        />

        <AiCreditConfirmationPreference
          checked={confirmBeforeGenerate}
          onChange={setConfirmBeforeGenerate}
        />

        <SafeModeNotice variant="green" compact={true} className="mt-2" />

        <Button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="gap-2 w-full sm:w-auto"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generando preguntas…
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {hasExistingQuestions ? "Regenerar preguntas con IA" : "Generar preguntas finales con IA"}
            </>
          )}
        </Button>
      </div>
    </>
  );
}
