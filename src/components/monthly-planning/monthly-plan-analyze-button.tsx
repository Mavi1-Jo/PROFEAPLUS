"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2 } from "lucide-react";
import { analyzeMonthlyPlanDocument } from "@/app/actions/monthly-planning";
import type { MonthlyPlanCreditMode } from "@/app/actions/monthly-planning";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";

interface MonthlyPlanAnalyzeButtonProps {
  planId: string;
  defaultMode: MonthlyPlanCreditMode;
  hasDocuments: boolean;
}

export function MonthlyPlanAnalyzeButton({
  planId,
  defaultMode,
  hasDocuments,
}: MonthlyPlanAnalyzeButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [selectedMode, setSelectedMode] = useState<CreditMode>(defaultMode);
  const [estimateData, setEstimateData] = useState<Pick<
    AiOperationEstimate,
    "hasAhorroMode" | "hasCompletoMode"
  > | null>(null);

  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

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

  async function doGenerate() {
    setLoading(true);

    const currentPayload = JSON.stringify({ planId, creditMode: selectedMode });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await analyzeMonthlyPlanDocument(planId, {
        creditMode: selectedMode,
        idempotencyKey: currentKey,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success(`Mapa mensual propuesto: ${result.data.weeksCreated} semana(s) sugerida(s)`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch (err) {
      console.error("[analyze-button] unexpected error", safeErrorInfo(err));
      toast.error("No pudimos analizar el documento. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!requireAuth()) return;

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("monthly_planning_analyze_document");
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
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="proponer mapa de semanas con IA"
      />

      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Proponer mapa mensual de semanas"
        description={
          hasDocuments
            ? "Profe A+ analizará el documento base y propondrá un mapa de semanas para la planificación. Revisa el consumo estimado antes de continuar."
            : "Profe A+ usará los datos del plan (asignatura, nivel, objetivo general) para proponer un mapa de semanas. Puedes agregar un documento base para una propuesta más precisa."
        }
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="border rounded-lg p-4 bg-card space-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Proponer mapa de semanas
          </p>
          <p className="text-xs text-muted-foreground">
            {hasDocuments
              ? "Profe A+ leerá el documento base y sugerirá objetivos, contenidos y actividades para cada semana."
              : "Profe A+ usará los datos del plan para sugerir un mapa de semanas. Puedes agregar un documento base para una propuesta más ajustada al currículum."}
          </p>
        </div>

        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />

        <AiCreditEstimateBox
          operationType="monthly_planning_analyze_document"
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
          disabled={loading}
          className="gap-2 w-full sm:w-auto"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analizando...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Proponer mapa de semanas
            </>
          )}
        </Button>
      </div>
    </>
  );
}
