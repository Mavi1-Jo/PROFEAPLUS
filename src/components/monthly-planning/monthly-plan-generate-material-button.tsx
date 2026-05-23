"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2 } from "lucide-react";
import { generateMonthlyPlanWeekMaterial } from "@/app/actions/monthly-planning";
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

const MATERIAL_TYPE_OPTIONS: { value: MonthlyPlanMaterialType; label: string }[] = [
  { value: "week_plan", label: "Plan de clase semanal" },
  { value: "guide", label: "Guía del docente" },
  { value: "test", label: "Evaluación" },
  { value: "teacher_checklist", label: "Lista de cotejo" },
];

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

  const [selectedMaterialType, setSelectedMaterialType] =
    useState<MonthlyPlanMaterialType>("week_plan");
  const [selectedMode, setSelectedMode] = useState<CreditMode>(defaultMode);
  const [estimateData, setEstimateData] = useState<Pick<
    AiOperationEstimate,
    "hasAhorroMode" | "hasCompletoMode"
  > | null>(null);

  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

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
    try {
      const result = await generateMonthlyPlanWeekMaterial(weekId, {
        materialType: selectedMaterialType,
        creditMode: selectedMode,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const typeLabel =
        MATERIAL_TYPE_OPTIONS.find((o) => o.value === selectedMaterialType)?.label ??
        selectedMaterialType;
      toast.success(`${typeLabel} generado con éxito`);
      router.refresh();
    } catch {
      toast.error("No pudimos generar el material. Intenta nuevamente.");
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

  const selectedTypeLabel =
    MATERIAL_TYPE_OPTIONS.find((o) => o.value === selectedMaterialType)?.label ?? "";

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
        title="Generar material con IA"
        description={`Profe A+ generará: ${selectedTypeLabel}. Revisa el consumo estimado antes de continuar.`}
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="border rounded-lg p-3 bg-card space-y-3">
        <p className="text-xs font-medium flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          Generar material con IA
        </p>

        <div className="space-y-1">
          <Label className="text-xs font-medium">Tipo de material</Label>
          <Select
            value={selectedMaterialType}
            onValueChange={(v) => setSelectedMaterialType(v as MonthlyPlanMaterialType)}
            disabled={loading}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MATERIAL_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <AiCreditModeSelector
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
          hasAhorroMode={estimateData?.hasAhorroMode ?? false}
          hasCompletoMode={estimateData?.hasCompletoMode ?? false}
        />

        <AiCreditEstimateBox
          operationType="monthly_planning_generate_week_materials"
          mode={selectedMode}
          onEstimateLoaded={setEstimateData}
        />

        <AiCreditConfirmationPreference
          checked={confirmBeforeGenerate}
          onChange={setConfirmBeforeGenerate}
        />

        <Button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="gap-1.5 w-full sm:w-auto text-xs h-8"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Generando...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Generar {selectedTypeLabel}
            </>
          )}
        </Button>
      </div>
    </>
  );
}
