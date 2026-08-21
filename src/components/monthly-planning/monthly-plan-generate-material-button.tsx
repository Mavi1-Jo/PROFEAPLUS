"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";


import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, Check } from "lucide-react";
import { generateMonthlyPlanWeekMaterials } from "@/app/actions/monthly-planning";
import type { MonthlyPlanCreditMode, MonthlyPlanMaterialType } from "@/app/actions/monthly-planning";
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
import { cn } from "@/lib/utils";

const MATERIAL_TYPE_OPTIONS: { value: MonthlyPlanMaterialType; label: string }[] = [
  { value: "week_plan", label: "Plan de clase semanal" },
  { value: "guide", label: "Guía del docente" },
  { value: "test", label: "Evaluación" },
  { value: "teacher_checklist", label: "Lista de cotejo" },
];

const MAX_BY_MODE: Record<MonthlyPlanCreditMode, number> = {
  ahorro: 2,
  standard: 4,
  completo: 4,
};

const DEFAULTS_BY_MODE: Record<MonthlyPlanCreditMode, MonthlyPlanMaterialType[]> = {
  ahorro: ["week_plan", "teacher_checklist"],
  standard: ["week_plan", "guide", "test", "teacher_checklist"],
  completo: ["week_plan", "guide", "test", "teacher_checklist"],
};

const MODE_LIMIT_LABEL: Record<MonthlyPlanCreditMode, string> = {
  ahorro: "Rápido: hasta 2 materiales por paquete",
  standard: "Recomendado: hasta 4 materiales por paquete",
  completo: "Avanzado: hasta 4 materiales con mayor profundidad",
};

interface MonthlyPlanGenerateMaterialButtonProps {
  weekId: string;
  defaultMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanGenerateMaterialButton({
  weekId,
  defaultMode,
}: MonthlyPlanGenerateMaterialButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [selectedTypes, setSelectedTypes] = useState<MonthlyPlanMaterialType[]>(
    DEFAULTS_BY_MODE[defaultMode]
  );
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

  const limit = MAX_BY_MODE[selectedMode as MonthlyPlanCreditMode] ?? 4;
  const isAtLimit = selectedTypes.length >= limit;

  function handleModeChange(newMode: CreditMode) {
    setSelectedMode(newMode);
    const newLimit = MAX_BY_MODE[newMode as MonthlyPlanCreditMode] ?? 4;
    setSelectedTypes((prev) => {
      if (prev.length > newLimit) {
        return DEFAULTS_BY_MODE[newMode as MonthlyPlanCreditMode];
      }
      return prev;
    });
  }

  function toggleMaterial(type: MonthlyPlanMaterialType) {
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) return prev; // debe quedar al menos 1
        return prev.filter((t) => t !== type);
      } else {
        if (prev.length >= limit) return prev; // límite alcanzado
        return [...prev, type];
      }
    });
  }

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

    const currentPayload = JSON.stringify({
      weekId,
      materialTypes: selectedTypes,
      creditMode: selectedMode as MonthlyPlanCreditMode,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateMonthlyPlanWeekMaterials(weekId, {
        materialTypes: selectedTypes,
        creditMode: selectedMode as MonthlyPlanCreditMode,
        idempotencyKey: currentKey,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success(`Paquete generado: ${result.data.materialIds.length} material(es) listo(s)`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      router.refresh();
    } catch {
      toast.error("No pudimos generar el paquete de materiales. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    if (!requireAuth()) return;

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi(
        "monthly_planning_generate_week_materials"
      );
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

  const selectedLabels = selectedTypes
    .map((t) => MATERIAL_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t)
    .join(", ");

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar materiales con IA"
      />

      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar paquete semanal"
        description={`Profe A+ generará: ${selectedLabels}.`}
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="border rounded-lg p-3 bg-card space-y-3">
        <p className="text-xs font-medium flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          Generar paquete semanal con IA
        </p>

        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={handleModeChange}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />

        {/* Multi-selector de materiales */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium">Materiales a generar</span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {selectedTypes.length}/{limit}
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {MODE_LIMIT_LABEL[selectedMode as MonthlyPlanCreditMode]}
          </p>
          <div className="space-y-0.5">
            {MATERIAL_TYPE_OPTIONS.map((opt) => {
              const isSelected = selectedTypes.includes(opt.value);
              const isDisabledByLimit = !isSelected && isAtLimit;
              const isDisabled = loading || isDisabledByLimit;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => toggleMaterial(opt.value)}
                  className={cn(
                    "flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left w-full transition-colors",
                    isSelected
                      ? "bg-primary/10 text-primary font-medium"
                      : isDisabled
                      ? "text-muted-foreground/40 cursor-not-allowed"
                      : "hover:bg-muted/60 text-foreground cursor-pointer"
                  )}
                >
                  <div
                    className={cn(
                      "w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors",
                      isSelected
                        ? "bg-primary border-primary"
                        : "border-muted-foreground/40 bg-background"
                    )}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                  </div>
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-muted-foreground">
            Se generará el paquete semanal seleccionado.
          </p>
        </div>

        <AiCreditEstimateBox
          operationType="monthly_planning_generate_week_materials"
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
          disabled={loading || selectedTypes.length === 0}
          className="gap-1.5 w-full sm:w-auto text-xs h-8"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Generando paquete...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Generar paquete semanal
            </>
          )}
        </Button>
      </div>
    </>
  );
}
