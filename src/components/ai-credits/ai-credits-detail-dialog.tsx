"use client";

import { Coins, CalendarDays, Package, Info, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { AiCreditsUiState } from "@/app/actions/ai-credits-ui";
import { FREE_TRIAL_CREDITS } from "@/lib/plans";

// ── Helpers ──────────────────────────────────────────────────────────────────

const PLAN_LABELS: Record<string, string> = {
  free: "Plan gratuito",
  aula: "Plan Aula",
  avanza: "Plan Avanza",
  potencia: "Plan Potencia",
  admin: "Administrador",
  demo: "Demo",
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-CL", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function formatNumber(n: number): string {
  return n.toLocaleString("es-CL");
}

const SOURCE_LABELS: Record<string, string> = {
  monthly_grant: "Créditos mensuales",
  plan_renewal: "Renovación de plan",
  recharge: "Recarga",
  promo: "Promoción",
  manual: "Asignación manual",
};

// ── Status bar colors ────────────────────────────────────────────────────────

const STATUS_BAR_COLOR: Record<string, string> = {
  normal: "bg-primary",
  accelerated: "bg-amber-500",
  low: "bg-orange-500",
  empty: "bg-destructive",
};

// ── Component ────────────────────────────────────────────────────────────────

interface AiCreditsDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: AiCreditsUiState & { visible: true };
}

export function AiCreditsDetailDialog({
  open,
  onOpenChange,
  state,
}: AiCreditsDetailDialogProps) {
  const isFree = state.planType === "free";

  const percentage = isFree
    ? Math.min(100, Math.max(0, (state.balance / FREE_TRIAL_CREDITS) * 100))
    : state.monthlyGrant > 0
      ? Math.min(100, Math.max(0, (state.usedThisPeriod / state.monthlyGrant) * 100))
      : 0;

  const barColor = STATUS_BAR_COLOR[state.status] ?? "bg-primary";

  const expiringLots = state.activeLots.filter((lot) => lot.expiresAt !== null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton className="sm:max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-base leading-snug">Créditos IA</DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                {PLAN_LABELS[state.planType] ?? state.planType}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Balance section */}
          <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-2xl font-semibold tabular-nums leading-none">
                  {formatNumber(state.balance)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {isFree ? "créditos de prueba disponibles" : "créditos disponibles"}
                </p>
              </div>
              {!isFree && state.monthlyGrant > 0 && (
                <p className="text-xs text-muted-foreground text-right">
                  de {formatNumber(state.monthlyGrant)} mensuales
                </p>
              )}
            </div>

            {/* Progress bar */}
            <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${percentage}%` }}
              />
            </div>

            <p className="text-xs text-muted-foreground">
              {isFree
                ? `${formatNumber(FREE_TRIAL_CREDITS - state.balance)} usados de ${formatNumber(FREE_TRIAL_CREDITS)} de prueba`
                : `${formatNumber(state.usedThisPeriod)} usados este mes`}
            </p>
          </div>

          {/* Period — solo planes de pago */}
          {!isFree && state.periodEnd && (
            <div className="flex items-start gap-2.5 text-sm">
              <CalendarDays className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Renovación del período</p>
                <p className="text-sm font-medium">{formatDate(state.periodEnd)}</p>
              </div>
            </div>
          )}

          {/* Expiring lots */}
          {expiringLots.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="w-3.5 h-3.5" />
                <span>Lotes activos</span>
              </div>
              {expiringLots.map((lot, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-xs"
                >
                  <span className="text-muted-foreground">
                    {SOURCE_LABELS[lot.sourceType] ?? lot.sourceType}
                  </span>
                  <div className="text-right">
                    <span className="font-medium">{formatNumber(lot.creditsRemaining)} cr</span>
                    {lot.expiresAt && (
                      <p className="text-muted-foreground text-[10px] mt-0.5">
                        vence {formatDate(lot.expiresAt)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Educational text */}
          <div className="flex items-start gap-2.5 rounded-lg bg-muted/30 p-3">
            <Info className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              Las funciones simples consumen pocos créditos. Las acciones más completas,
              como documentos extensos o materiales avanzados, consumen más. Siempre te
              avisaremos antes de una acción de alto consumo.
            </p>
          </div>

          {/* Upsell para plan gratuito */}
          {isFree && (
            <div className="flex items-start gap-2.5 rounded-lg bg-primary/5 border border-primary/20 p-3">
              <Sparkles className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                Con un plan de pago obtienes créditos mensuales renovables (2.000–15.000 cr)
                para usar todas las funciones IA sin límite de prueba.
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
