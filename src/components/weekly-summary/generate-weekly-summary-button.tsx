"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';
import { SafeModeNotice } from '@/components/ai-safety/safe-mode-notice';


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BarChart3, Loader2 } from "lucide-react";
import { generateWeeklySummary, generateWeeklySummaryNarrative } from "@/app/actions/weekly-summary";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface GenerateWeeklySummaryButtonProps {
  weekStart?: string;
  weekEnd?: string;
  label?: string;
  /** Semana anterior todavía sin resumen: se ofrece generarla desde aquí. */
  previousWeek?: { weekStart: string; weekEnd: string };
}

export function GenerateWeeklySummaryButton({
  weekStart,
  weekEnd,
  label = "Generar resumen semanal",
  previousWeek,
}: GenerateWeeklySummaryButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);
  // Semana elegida: se conserva mientras se confirma la generación.
  const previousRef = useRef(false);

  // Credits mode state
  const [selectedMode, setSelectedMode] = useState<CreditMode>("standard");
  const [estimateData, setEstimateData] = useState<Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null>(null);

  // Credits confirmation preference
  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

  // Credits confirmation state
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);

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

    const isPrevious = previousRef.current && !!previousWeek;
    const range = isPrevious
      ? { weekStart: previousWeek.weekStart, weekEnd: previousWeek.weekEnd }
      : weekStart && weekEnd
      ? { weekStart, weekEnd }
      : undefined;
    const currentPayload = JSON.stringify({ ...range, creditMode: selectedMode });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const { summaryId, noActivity } = await generateWeeklySummary(range);
      if (noActivity || !summaryId) {
        toast.info(`No hubo actividad ${isPrevious ? "la semana anterior" : "esta semana"}, así que no se generó un resumen.`);
      } else {
        // Also generate the AI narrative with the selected mode in one step.
        await generateWeeklySummaryNarrative(summaryId, selectedMode, { idempotencyKey: currentKey });
        toast.success("Resumen semanal generado");
      }
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate(previous: boolean) {
    if (!requireAuth()) return;
    previousRef.current = previous;

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("generate_weekly_summary");
      if (estimateResult.ok && confirmBeforeGenerate) {
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
      // confirmBeforeGenerate=false, or credits UI off/unavailable → generate directly
    } catch {
      // Estimate fetch failed unexpectedly → generate directly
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
        featureName="resumen semanal con IA"
      />
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar resumen semanal"
        description="La IA preparará un resumen con alertas, avances y acciones sugeridas. Revisa el consumo estimado antes de continuar."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />
      <div className="flex flex-col items-start gap-2">
        <div className="w-full mb-2">
          <SafeModeNotice variant="yellow" compact={true} className="mt-2" />
        </div>
        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />
        <AiCreditEstimateBox
          operationType="generate_weekly_summary"
          mode={selectedMode}
          onEstimateLoaded={setEstimateData}
        />
        <AiCreditConfirmationPreference
          checked={confirmBeforeGenerate}
          onChange={setConfirmBeforeGenerate}
          className="w-full"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => handleGenerate(false)}
          disabled={loading}
          className="gap-2"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <BarChart3 className="w-4 h-4" />
          )}
          {loading ? "Generando..." : label}
        </Button>
        {previousWeek && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleGenerate(true)}
            disabled={loading}
          >
            Generar resumen de la semana anterior
          </Button>
        )}
      </div>
    </>
  );
}
