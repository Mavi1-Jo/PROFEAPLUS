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
            <Loader2 className="w-4 h-4 text-primary shrink-0" />
            <DialogTitle>Confirmar generación con IA</DialogTitle>
          </div>
          <DialogDescription>
            {description ?? "La IA generará una propuesta para que puedas revisarla antes de usarla."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 py-2">
            <p className="text-sm font-medium">{title}</p>
            {selectedMode !== "standard" && (
              <span className="shrink-0 rounded-full border bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Modo: {MODE_LABELS[selectedMode]}
              </span>
            )}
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
            ) : null}
            Generar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
