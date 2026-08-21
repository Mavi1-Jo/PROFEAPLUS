"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, X } from "lucide-react";
import { adjustMonthlyPlanMaterial } from "@/app/actions/monthly-planning";
import type { MonthlyPlanCreditMode } from "@/app/actions/monthly-planning";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { cn } from "@/lib/utils";

const INSTRUCTION_MAX = 1500;
const INSTRUCTION_MIN = 10;

interface MonthlyPlanAdjustMaterialFormProps {
  materialId: string;
  defaultMode: MonthlyPlanCreditMode;
  onClose: () => void;
}

export function MonthlyPlanAdjustMaterialForm({
  materialId,
  defaultMode,
  onClose,
}: MonthlyPlanAdjustMaterialFormProps) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [selectedMode, setSelectedMode] = useState<CreditMode>(defaultMode);
  const [loading, setLoading] = useState(false);
  const [estimateData, setEstimateData] = useState<Pick<
    AiOperationEstimate,
    "hasAhorroMode" | "hasCompletoMode"
  > | null>(null);

  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  const charCount = instruction.length;
  const isValid = charCount >= INSTRUCTION_MIN && charCount <= INSTRUCTION_MAX;

  const charColor =
    charCount > INSTRUCTION_MAX
      ? "text-destructive"
      : charCount > INSTRUCTION_MAX * 0.85
      ? "text-amber-600"
      : "text-muted-foreground";

  async function doAdjust() {
    setLoading(true);

    const currentPayload = JSON.stringify({
      materialId,
      instruction,
      creditMode: selectedMode as MonthlyPlanCreditMode,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await adjustMonthlyPlanMaterial(materialId, {
        instruction,
        creditMode: selectedMode as MonthlyPlanCreditMode,
        idempotencyKey: currentKey,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success("Versión ajustada creada");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
      onClose();
    } catch {
      toast.error("No pudimos generar el ajuste. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!isValid) return;

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("monthly_planning_adjust_material");
      if (estimateResult.ok && confirmBeforeGenerate) {
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
    } catch {
      // Estimate fetch failed → generate directly
    }

    await doAdjust();
  }

  async function handleConfirm() {
    setConfirmationOpen(false);
    await doAdjust();
  }

  return (
    <>
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar versión ajustada"
        description="Profe A+ creará una nueva versión del material. El original se mantendrá guardado."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="border rounded-lg p-3 bg-card space-y-3 mt-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Ajustar con IA
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={loading}
            className="h-6 w-6 text-muted-foreground hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
            ¿Qué quieres ajustar?
          </label>
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={loading}
            rows={3}
            maxLength={INSTRUCTION_MAX + 50}
            placeholder="Ej: Simplifica el lenguaje para 3° básico. Agrega preguntas de análisis. Adapta para enfoque inclusivo..."
            className={cn(
              "w-full text-xs rounded border bg-background px-2.5 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-primary",
              loading && "opacity-60 cursor-not-allowed"
            )}
          />
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-muted-foreground">
              Profe A+ creará una nueva versión del material. El original se mantendrá guardado.
            </p>
            <span className={cn("text-[10px] tabular-nums shrink-0 ml-2", charColor)}>
              {charCount}/{INSTRUCTION_MAX}
            </span>
          </div>
        </div>

        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />

        <AiCreditEstimateBox
          operationType="monthly_planning_adjust_material"
          mode={selectedMode}
          onEstimateLoaded={setEstimateData}
        />

        <AiCreditConfirmationPreference
          checked={confirmBeforeGenerate}
          onChange={setConfirmBeforeGenerate}
        />

        <SafeModeNotice variant="green" compact={true} />

        <Button
          type="button"
          onClick={handleGenerate}
          disabled={loading || !isValid}
          className="gap-1.5 w-full sm:w-auto text-xs h-8"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Generando ajuste...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Generar versión ajustada
            </>
          )}
        </Button>
      </div>
    </>
  );
}
