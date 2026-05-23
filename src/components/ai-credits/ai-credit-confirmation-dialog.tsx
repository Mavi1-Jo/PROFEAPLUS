"use client";

import { useState } from "react";
import { Coins, Info, Loader2 } from "lucide-react";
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
import type { CreditMode } from "./ai-credit-mode-selector";

// ── Types ────────────────────────────────────────────────────────────────────

export type { CreditMode };

export interface AiCreditConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  estimate: AiOperationEstimate | null;
  selectedMode?: CreditMode;
  onSelectedModeChange?: (mode: CreditMode) => void;
  onConfirm: () => void;
  loading?: boolean;
  // When provided, shows a "No volver a mostrar" option inside the dialog.
  // Called only when user confirms with the checkbox checked.
  onDisableConfirmation?: () => void;
}

const MODE_LABELS: Record<CreditMode, string> = {
  ahorro: "Ahorro",
  standard: "Estándar",
  completo: "Completo",
};

function effectiveCost(estimate: AiOperationEstimate, mode: CreditMode): number {
  if (mode === "ahorro" && estimate.hasAhorroMode && estimate.ahorroEstimate != null) {
    return estimate.ahorroEstimate;
  }
  if (mode === "completo" && estimate.hasCompletoMode && estimate.completoEstimate != null) {
    return estimate.completoEstimate;
  }
  return estimate.creditsEstimate;
}

// ── Component ────────────────────────────────────────────────────────────────

export function AiCreditConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  estimate,
  selectedMode = "standard",
  onConfirm,
  loading = false,
  onDisableConfirmation,
}: AiCreditConfirmationDialogProps) {
  const [disableFuture, setDisableFuture] = useState(false);
  const cost = estimate ? effectiveCost(estimate, selectedMode) : null;

  function handleConfirm() {
    if (disableFuture && onDisableConfirmation) {
      onDisableConfirmation();
    }
    setDisableFuture(false);
    onConfirm();
  }

  function handleCancel() {
    setDisableFuture(false);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={loading ? undefined : onOpenChange}>
      <DialogContent showCloseButton={!loading} className="sm:max-w-sm">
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
            No pudimos cargar la estimación. Puedes continuar igual.
          </p>
        ) : (
          <div className="space-y-3">
            {/* Operation label + mode badge */}
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{title}</p>
              <span className="shrink-0 rounded-full border bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Modo: {MODE_LABELS[selectedMode]}
              </span>
            </div>

            {/* Compact cost box */}
            <div className="rounded-lg border bg-muted/30 px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Costo estimado</span>
              <div className="text-right">
                <span className="text-lg font-semibold tabular-nums text-foreground">
                  {cost!.toLocaleString("es-CL")} cr
                </span>
                {selectedMode === "standard" && estimate.creditsMin !== estimate.creditsMax && (
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    rango: {estimate.creditsMin.toLocaleString("es-CL")}–
                    {estimate.creditsMax.toLocaleString("es-CL")} cr
                  </p>
                )}
              </div>
            </div>

            {/* Educational note */}
            <div className="flex items-start gap-2 rounded-lg bg-muted/30 p-3">
              <Info className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                Los créditos se confirman solo cuando la generación termina exitosamente.
                Si algo falla, no se descuentan.
              </p>
            </div>

            {/* "No volver a mostrar" option — only when caller supports disabling */}
            {onDisableConfirmation && (
              <label className="flex items-center gap-2 cursor-pointer select-none group">
                <input
                  type="checkbox"
                  checked={disableFuture}
                  onChange={(e) => setDisableFuture(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input accent-primary cursor-pointer"
                />
                <span className="text-[11px] text-muted-foreground group-hover:text-foreground transition-colors">
                  No volver a mostrar esta confirmación
                </span>
              </label>
            )}
          </div>
        )}

        <DialogFooter showCloseButton={false}>
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={loading}
          >
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Coins className="w-4 h-4" />
            )}
            {cost != null
              ? `Generar · ${cost.toLocaleString("es-CL")} cr`
              : "Generar con Créditos IA"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
