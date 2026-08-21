"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { suggestTestPrepBlueprint } from "@/app/actions/test-prep";
import type { TestPrepCreditMode } from "@/app/actions/test-prep";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";

const OPERATION_TYPE = "test_prep_suggest_blueprint";

interface TestPrepBlueprintGenerateButtonProps {
  documentId: string;
  defaultMode: TestPrepCreditMode;
  label?: string;
}

export function TestPrepBlueprintGenerateButton({
  documentId,
  defaultMode,
  label = "Sugerir estructura con IA",
}: TestPrepBlueprintGenerateButtonProps) {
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
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  async function doGenerate() {
    setLoading(true);

    const currentPayload = JSON.stringify({ documentId, creditMode: selectedMode });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await suggestTestPrepBlueprint(documentId, {
        creditMode: selectedMode,
        idempotencyKey: currentKey,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success("Estructura generada correctamente.");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch {
      toast.error("No pudimos generar la estructura. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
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
    await doGenerate();
  }

  async function handleConfirm() {
    setConfirmationOpen(false);
    await doGenerate();
  }

  return (
    <>
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Sugerir estructura del material"
        description="Profe A+ analizará el contenido y generará una estructura editable con secciones, tipos de preguntas y distribución de puntaje. Las preguntas finales se generarán en el siguiente paso."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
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

        <p className="text-[11px] text-muted-foreground">
          Esta acción genera solo la estructura. Las preguntas finales se generarán después.
        </p>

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
              Generando estructura…
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {label}
            </>
          )}
        </Button>
      </div>
    </>
  );
}
