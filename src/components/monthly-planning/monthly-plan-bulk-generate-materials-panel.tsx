"use client";

import { useState, useTransition } from "react";
import { Sparkles, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type {
  MonthlyPlanWeek,
  MonthlyPlanCreditMode,
  MonthlyPlanMaterialType,
} from "@/app/actions/monthly-planning";
import { generateMonthlyPlanSelectedWeeksMaterials } from "@/app/actions/monthly-planning";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import type { CreditMode } from "@/lib/credits";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const ELIGIBLE_STATUSES = new Set(["approved", "generated"]);

const MATERIAL_OPTIONS: { type: MonthlyPlanMaterialType; label: string }[] = [
  { type: "week_plan", label: "Plan de clase semanal" },
  { type: "guide", label: "Guía del docente" },
  { type: "test", label: "Evaluación con respuestas" },
  { type: "teacher_checklist", label: "Lista de cotejo docente" },
];

const MAX_BY_MODE: Record<MonthlyPlanCreditMode, number> = {
  ahorro: 2,
  standard: 4,
  completo: 4,
};

function effectiveCost(estimate: AiOperationEstimate, mode: MonthlyPlanCreditMode): number {
  if (mode === "ahorro" && estimate.hasAhorroMode && estimate.ahorroEstimate != null)
    return estimate.ahorroEstimate;
  if (mode === "completo" && estimate.hasCompletoMode && estimate.completoEstimate != null)
    return estimate.completoEstimate;
  return estimate.creditsEstimate;
}

interface MonthlyPlanBulkGenerateMaterialsPanelProps {
  planId: string;
  weeks: MonthlyPlanWeek[];
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanBulkGenerateMaterialsPanel({
  planId,
  weeks,
  planCreditMode,
}: MonthlyPlanBulkGenerateMaterialsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const eligibleWeeks = weeks.filter((w) => ELIGIBLE_STATUSES.has(w.status));

  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedWeekIds, setSelectedWeekIds] = useState<string[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<MonthlyPlanMaterialType[]>([
    "week_plan",
    "guide",
  ]);
  const [selectedMode, setSelectedMode] = useState<MonthlyPlanCreditMode>(planCreditMode);
  const [estimateData, setEstimateData] = useState<AiOperationEstimate | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (eligibleWeeks.length < 2) return null;

  const maxMaterials = MAX_BY_MODE[selectedMode];
  const costPerWeek = estimateData ? effectiveCost(estimateData, selectedMode) : null;
  const totalCost = costPerWeek != null ? costPerWeek * selectedWeekIds.length : null;
  const hasSelectedGeneratedWeeks = selectedWeekIds.some((id) => {
    const w = eligibleWeeks.find((wk) => wk.id === id);
    return w?.status === "generated";
  });

  function toggleWeek(weekId: string) {
    setSelectedWeekIds((prev) =>
      prev.includes(weekId) ? prev.filter((id) => id !== weekId) : [...prev, weekId]
    );
  }

  function toggleMaterial(type: MonthlyPlanMaterialType) {
    setSelectedMaterials((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== type);
      }
      if (prev.length >= maxMaterials) return prev;
      return [...prev, type];
    });
  }

  function handleModeChange(mode: CreditMode) {
    const m = mode as MonthlyPlanCreditMode;
    setSelectedMode(m);
    const max = MAX_BY_MODE[m];
    if (selectedMaterials.length > max) {
      setSelectedMaterials(selectedMaterials.slice(0, max));
    }
  }

  function handleGenerate() {
    if (selectedWeekIds.length === 0 || selectedMaterials.length === 0) return;
    setConfirmOpen(true);
  }

  function handleConfirm() {
    startTransition(async () => {
      const result = await generateMonthlyPlanSelectedWeeksMaterials(planId, {
        weekIds: selectedWeekIds,
        materialTypes: selectedMaterials,
        creditMode: selectedMode,
      });

      setConfirmOpen(false);

      if (result.ok) {
        const { totalWeeksGenerated, totalWeeksRequested, failedWeekIds } = result.data;
        if (failedWeekIds.length > 0) {
          toast.warning(
            `Se generaron materiales para ${totalWeeksGenerated} de ${totalWeeksRequested} semanas. Una semana quedó pendiente, intenta nuevamente con ella.`
          );
        } else {
          toast.success(`Materiales generados para ${totalWeeksGenerated} semana${totalWeeksGenerated !== 1 ? "s" : ""}.`);
        }
        setSelectedWeekIds([]);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="border rounded-lg bg-card overflow-hidden">
      {/* Header colapsable */}
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary/70" />
          <span className="text-sm font-medium">Generar materiales para varias semanas</span>
          <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            {eligibleWeeks.length} semanas disponibles
          </span>
        </div>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        )}
      </button>

      {isExpanded && (
        <div className="px-4 pb-4 space-y-4 border-t">
          <p className="text-xs text-muted-foreground pt-3">
            Selecciona las semanas aprobadas que quieras preparar ahora. Profe A+ generará un paquete por cada semana seleccionada.
          </p>

          {/* Selector de semanas */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">Semanas a generar</p>
            <div className="grid grid-cols-1 gap-1">
              {eligibleWeeks.map((week) => {
                const isSelected = selectedWeekIds.includes(week.id);
                return (
                  <button
                    key={week.id}
                    type="button"
                    onClick={() => toggleWeek(week.id)}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2 rounded-md border text-sm transition-colors text-left",
                      isSelected
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-foreground hover:bg-muted/40"
                    )}
                  >
                    <div
                      className={cn(
                        "w-4 h-4 rounded border flex items-center justify-center shrink-0",
                        isSelected
                          ? "bg-primary border-primary"
                          : "border-muted-foreground/40"
                      )}
                    >
                      {isSelected && (
                        <span className="text-[10px] text-primary-foreground font-bold">✓</span>
                      )}
                    </div>
                    <span className="font-medium">Semana {week.week_number}</span>
                    {week.week_label && (
                      <span className="text-xs text-muted-foreground truncate">
                        — {week.week_label}
                      </span>
                    )}
                    <span
                      className={cn(
                        "ml-auto text-xs px-1.5 py-0.5 rounded-full shrink-0",
                        week.status === "approved"
                          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                      )}
                    >
                      {week.status === "approved" ? "Aprobada" : "Generada"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de materiales */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">
              Materiales a generar{" "}
              <span className="font-normal text-muted-foreground">(máx. {maxMaterials})</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {MATERIAL_OPTIONS.map((opt) => {
                const isSelected = selectedMaterials.includes(opt.type);
                const isDisabled = !isSelected && selectedMaterials.length >= maxMaterials;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => toggleMaterial(opt.type)}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : isDisabled
                        ? "bg-muted text-muted-foreground/50 cursor-not-allowed"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector de modo */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">Modo de generación</p>
            <AiCreditModeSelector
              selectedMode={selectedMode}
              onModeChange={handleModeChange}
              hasAhorroMode={estimateData?.hasAhorroMode ?? true}
              hasCompletoMode={estimateData?.hasCompletoMode ?? true}
            />
          </div>

          {/* AiCreditEstimateBox oculto — solo para obtener el estimate via callback */}
          <AiCreditEstimateBox
            operationType="monthly_planning_generate_week_materials"
            mode={selectedMode}
            onEstimateLoaded={setEstimateData}
            className="hidden"
          />

          {/* Resumen de costo total */}
          {estimateData && selectedWeekIds.length > 0 && costPerWeek != null && (
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2.5 space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Costo por semana</span>
                <span>{costPerWeek.toLocaleString("es-CL")} créditos</span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Semanas seleccionadas</span>
                <span>{selectedWeekIds.length}</span>
              </div>
              <div className="flex justify-between text-sm font-medium border-t border-border pt-1 mt-1">
                <span>Costo total estimado</span>
                <span>{totalCost?.toLocaleString("es-CL")} créditos</span>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Se cobrará un paquete semanal por cada semana seleccionada.
              </p>
            </div>
          )}

          {/* Advertencia: semanas ya con materiales */}
          {hasSelectedGeneratedWeeks && (
            <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Algunas semanas seleccionadas ya tienen materiales. Se creará una nueva versión en borrador sin eliminar las anteriores.
              </span>
            </div>
          )}

          {/* Botón generar */}
          <button
            type="button"
            disabled={selectedWeekIds.length === 0 || selectedMaterials.length === 0 || isPending}
            onClick={handleGenerate}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            {selectedWeekIds.length === 0
              ? "Selecciona semanas"
              : `Generar paquetes para ${selectedWeekIds.length} semana${selectedWeekIds.length > 1 ? "s" : ""}`}
          </button>
        </div>
      )}

      {/* Confirmación obligatoria — sin toggle de preferencia */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar generación multi-semana</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Vas a generar paquetes para{" "}
              <span className="font-medium text-foreground">
                {selectedWeekIds.length} semana{selectedWeekIds.length > 1 ? "s" : ""}
              </span>
              .
            </p>
            {totalCost != null && (
              <div className="rounded-md border bg-muted/30 px-3 py-2.5 space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Costo por semana</span>
                  <span>{costPerWeek?.toLocaleString("es-CL")} cr</span>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Costo total estimado</span>
                  <span>{totalCost.toLocaleString("es-CL")} créditos</span>
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Se cobrará un paquete semanal por cada semana seleccionada. Los créditos se descuentan solo si la generación es exitosa.
            </p>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
              className="px-4 py-2 rounded-md border text-sm font-medium text-muted-foreground hover:bg-muted transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isPending}
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 hover:bg-primary/90 transition-colors"
            >
              {isPending
                ? "Generando…"
                : totalCost != null
                ? `Generar paquetes · ${totalCost.toLocaleString("es-CL")} cr`
                : "Generar paquetes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
