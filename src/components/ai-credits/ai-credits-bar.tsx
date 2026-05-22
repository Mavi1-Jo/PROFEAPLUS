"use client";

import { useState } from "react";
import { Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiCreditsDetailDialog } from "@/components/ai-credits/ai-credits-detail-dialog";
import type { AiCreditsUiState, AiCreditsStatus } from "@/app/actions/ai-credits-ui";
import { FREE_TRIAL_CREDITS } from "@/lib/plans";

// ── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_BAR_COLOR: Record<AiCreditsStatus, string> = {
  normal: "bg-primary",
  accelerated: "bg-amber-500",
  low: "bg-orange-500",
  empty: "bg-destructive",
};

const STATUS_TEXT_COLOR: Record<AiCreditsStatus, string> = {
  normal: "text-muted-foreground",
  accelerated: "text-amber-600 dark:text-amber-400",
  low: "text-orange-600 dark:text-orange-400",
  empty: "text-destructive",
};

function formatNumber(n: number): string {
  return n.toLocaleString("es-CL");
}

// ── Component ────────────────────────────────────────────────────────────────

interface AiCreditsBarProps {
  state: AiCreditsUiState;
}

export function AiCreditsBar({ state }: AiCreditsBarProps) {
  const [open, setOpen] = useState(false);

  if (!state.visible) return null;

  const isFree = state.planType === "free";
  const percentage = isFree
    ? Math.min(100, Math.max(0, (state.balance / FREE_TRIAL_CREDITS) * 100))
    : state.monthlyGrant > 0
      ? Math.min(100, Math.max(0, (state.usedThisPeriod / state.monthlyGrant) * 100))
      : 0;

  const barColor = STATUS_BAR_COLOR[state.status];
  const textColor = STATUS_TEXT_COLOR[state.status];
  const creditsLabel = isFree ? "Créditos de prueba:" : "Créditos IA:";

  return (
    <>
      <div className="border-b bg-card px-4 py-2 md:px-6 shrink-0">
        <div className="flex items-center gap-3">
          {/* Icon — hidden on small mobile to save space */}
          <Coins className="hidden sm:block w-3.5 h-3.5 text-muted-foreground shrink-0" />

          {/* Text + progress */}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              {/* Desktop: full text */}
              <span className="hidden sm:inline text-xs">
                <span className="font-medium text-foreground">{creditsLabel}</span>{" "}
                <span className="tabular-nums">{formatNumber(state.balance)}</span>
                {!isFree && state.monthlyGrant > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    / {formatNumber(state.monthlyGrant)}
                  </span>
                )}
                <span className={`ml-2 ${textColor}`}>· {state.message}</span>
              </span>

              {/* Mobile: compact text */}
              <span className="sm:hidden text-xs font-medium text-foreground">
                {creditsLabel}{" "}
                <span className="tabular-nums">{formatNumber(state.balance)}</span>
              </span>
            </div>

            {/* Thin progress bar */}
            <div className="relative h-1 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>

          {/* Detail button */}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setOpen(true)}
            className="shrink-0 text-muted-foreground"
          >
            <span className="hidden sm:inline">Ver detalle</span>
            <span className="sm:hidden text-xs">Ver</span>
          </Button>
        </div>
      </div>

      <AiCreditsDetailDialog
        open={open}
        onOpenChange={setOpen}
        state={state}
      />
    </>
  );
}
