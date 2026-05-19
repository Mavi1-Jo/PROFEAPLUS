"use client";

import { Coins, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";

// ── Types ────────────────────────────────────────────────────────────────────

export type CreditMode = "ahorro" | "standard" | "completo";

export interface AiCreditConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  estimate: AiOperationEstimate | null;
  selectedMode: CreditMode;
  onSelectedModeChange: (mode: CreditMode) => void;
  onConfirm: () => void;
  loading?: boolean;
}

// ── Mode card ────────────────────────────────────────────────────────────────

interface ModeCardProps {
  label: string;
  credits: number | null;
  isSelected: boolean;
  isAvailable: boolean;
  onClick?: () => void;
}

function ModeCard({ label, credits, isSelected, isAvailable, onClick }: ModeCardProps) {
  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={isAvailable ? onClick : undefined}
      className={cn(
        "flex flex-col items-center rounded-lg border-2 p-3 text-center transition-colors w-full",
        isSelected
          ? "border-primary bg-primary/5"
          : "border-border bg-muted/20",
        !isAvailable && "cursor-not-allowed opacity-50",
        isAvailable && !isSelected && "hover:border-muted-foreground/40"
      )}
    >
      <span className="text-xs font-medium text-muted-foreground mb-1">{label}</span>
      {credits != null ? (
        <span
          className={cn(
            "text-xl font-bold tabular-nums leading-none",
            isSelected ? "text-primary" : "text-foreground"
          )}
        >
          {credits.toLocaleString("es-CL")}
        </span>
      ) : (
        <span className="text-xl font-bold text-muted-foreground">—</span>
      )}
      <span className="text-[10px] text-muted-foreground mt-1">
        {isAvailable ? "Créditos IA" : "próximamente"}
      </span>
    </button>
  );
}

// ── Component ────────────────────────────────────────────────────────────────

export function AiCreditConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  estimate,
  selectedMode,
  onSelectedModeChange,
  onConfirm,
  loading = false,
}: AiCreditConfirmationDialogProps) {
  const creditsForMode =
    selectedMode === "ahorro" && estimate?.hasAhorroMode
      ? estimate.ahorroEstimate
      : selectedMode === "completo" && estimate?.hasCompletoMode
        ? estimate.completoEstimate
        : estimate?.creditsEstimate ?? null;

  return (
    <Dialog open={open} onOpenChange={loading ? undefined : onOpenChange}>
      <DialogContent showCloseButton={!loading} className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-0.5">
            <Coins className="w-4 h-4 text-primary shrink-0" />
            <DialogTitle>Confirmar uso de Créditos IA</DialogTitle>
          </div>
          <DialogDescription>
            {description ?? "Antes de generar, revisa el consumo estimado."}
          </DialogDescription>
        </DialogHeader>

        {estimate === null ? (
          <p className="text-sm text-muted-foreground py-2">
            No pudimos cargar la estimación de créditos. Puedes continuar con el flujo actual.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Operation label */}
            <p className="text-sm font-medium">{title}</p>

            {/* Mode selector — ahorro/completo disabled until backend supports them */}
            <div className="grid grid-cols-3 gap-2">
              <ModeCard
                label="Ahorro"
                credits={estimate.hasAhorroMode ? estimate.ahorroEstimate : null}
                isSelected={selectedMode === "ahorro"}
                isAvailable={false}
                onClick={() => onSelectedModeChange("ahorro")}
              />
              <ModeCard
                label="Estándar"
                credits={estimate.creditsEstimate}
                isSelected={selectedMode === "standard"}
                isAvailable={true}
                onClick={() => onSelectedModeChange("standard")}
              />
              <ModeCard
                label="Completo"
                credits={estimate.hasCompletoMode ? estimate.completoEstimate : null}
                isSelected={selectedMode === "completo"}
                isAvailable={false}
                onClick={() => onSelectedModeChange("completo")}
              />
            </div>

            {/* Range note */}
            <p className="text-xs text-muted-foreground text-center">
              Rango estimado: {estimate.creditsMin.toLocaleString("es-CL")}–
              {estimate.creditsMax.toLocaleString("es-CL")} Créditos IA
            </p>

            {/* Educational note */}
            <div className="flex items-start gap-2 rounded-lg bg-muted/30 p-3">
              <Info className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                Los Créditos IA se confirman solo cuando la generación termina exitosamente.
                Si algo falla, no se descuentan créditos.
              </p>
            </div>
          </div>
        )}

        <DialogFooter showCloseButton={false}>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancelar
          </Button>
          <Button onClick={onConfirm} disabled={loading}>
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Coins className="w-4 h-4" />
            )}
            {creditsForMode != null
              ? `Generar · ${creditsForMode.toLocaleString("es-CL")} cr`
              : "Generar con Créditos IA"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
