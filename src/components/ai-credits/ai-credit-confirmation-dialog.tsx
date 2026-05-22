"use client";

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

// ── Types ────────────────────────────────────────────────────────────────────

export type CreditMode = "ahorro" | "standard" | "completo";

export interface AiCreditConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  estimate: AiOperationEstimate | null;
  // Kept for backwards-compatibility — no longer used in rendering.
  selectedMode?: CreditMode;
  onSelectedModeChange?: (mode: CreditMode) => void;
  onConfirm: () => void;
  loading?: boolean;
}

// ── Component ────────────────────────────────────────────────────────────────

export function AiCreditConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  estimate,
  onConfirm,
  loading = false,
}: AiCreditConfirmationDialogProps) {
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
            {/* Operation label */}
            <p className="text-sm font-medium">{title}</p>

            {/* Compact cost box */}
            <div className="rounded-lg border bg-muted/30 px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Costo estimado</span>
              <div className="text-right">
                <span className="text-lg font-semibold tabular-nums text-foreground">
                  {estimate.creditsEstimate.toLocaleString("es-CL")} cr
                </span>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  rango: {estimate.creditsMin.toLocaleString("es-CL")}–
                  {estimate.creditsMax.toLocaleString("es-CL")} cr
                </p>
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
            {estimate != null
              ? `Generar · ${estimate.creditsEstimate.toLocaleString("es-CL")} cr`
              : "Generar con Créditos IA"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
