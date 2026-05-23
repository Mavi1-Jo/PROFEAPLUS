"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Coins } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAiCreditEstimateWithBalance } from "@/app/actions/ai-credits-ui";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import type { CreditMode } from "./ai-credit-mode-selector";

// ── Types ────────────────────────────────────────────────────────────────────

type LoadedEstimate = {
  operationType: string;
  estimate: AiOperationEstimate;
  balance: number | null;
};

// ── Component ────────────────────────────────────────────────────────────────

interface AiCreditEstimateBoxProps {
  operationType: string | null;
  mode?: CreditMode;
  onEstimateLoaded?: (estimate: AiOperationEstimate) => void;
  className?: string;
}

function estimateCostForMode(estimate: AiOperationEstimate, mode: CreditMode): number {
  if (mode === "ahorro" && estimate.hasAhorroMode && estimate.ahorroEstimate != null) {
    return estimate.ahorroEstimate;
  }
  if (mode === "completo" && estimate.hasCompletoMode && estimate.completoEstimate != null) {
    return estimate.completoEstimate;
  }
  return estimate.creditsEstimate;
}

export function AiCreditEstimateBox({
  operationType,
  mode = "standard",
  onEstimateLoaded,
  className,
}: AiCreditEstimateBoxProps) {
  const [loaded, setLoaded] = useState<LoadedEstimate | null>(null);
  const cancelRef = useRef(false);
  const onEstimateLoadedRef = useRef(onEstimateLoaded);
  useLayoutEffect(() => {
    onEstimateLoadedRef.current = onEstimateLoaded;
  });

  useEffect(() => {
    // All setState calls happen inside the async callback, never synchronously
    // in the effect body, to avoid cascading render warnings.
    if (!operationType) return;

    cancelRef.current = false;

    getAiCreditEstimateWithBalance(operationType)
      .then((result) => {
        if (cancelRef.current) return;
        if (result.ok && result.estimate) {
          setLoaded({ operationType, estimate: result.estimate, balance: result.balance });
          onEstimateLoadedRef.current?.(result.estimate);
        } else {
          setLoaded(null);
        }
      })
      .catch(() => {
        if (!cancelRef.current) setLoaded(null);
      });

    return () => {
      cancelRef.current = true;
    };
  }, [operationType]);

  // Hide when operationType is null, or while loading (stale operationType mismatch),
  // or when estimate is unavailable.
  if (!loaded || loaded.operationType !== operationType) return null;

  const { estimate, balance } = loaded;
  const displayCost = estimateCostForMode(estimate, mode);
  const balanceAfter = balance != null ? balance - displayCost : null;
  const wouldGoNegative = balanceAfter != null && balanceAfter < 0;

  return (
    <div
      className={cn(
        "rounded-md border bg-muted/30 px-3 py-2 flex items-start gap-2.5 text-xs",
        wouldGoNegative && "border-orange-300 bg-orange-50 dark:bg-orange-950/20",
        className
      )}
    >
      <Coins className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-muted-foreground leading-relaxed">
        <span>
          <span className="font-medium text-foreground">Costo estimado:</span>{" "}
          <span className="tabular-nums font-semibold text-foreground">
            {displayCost.toLocaleString("es-CL")} cr
          </span>
          {mode === "standard" && estimate.creditsMin !== estimate.creditsMax && (
            <span className="text-[10px] ml-1">
              ({estimate.creditsMin.toLocaleString("es-CL")}–
              {estimate.creditsMax.toLocaleString("es-CL")})
            </span>
          )}
        </span>

        {balance != null && (
          <span>
            <span className="font-medium">Saldo actual:</span>{" "}
            <span className="tabular-nums">{balance.toLocaleString("es-CL")}</span>
            {" → "}
            <span
              className={cn(
                "tabular-nums font-medium",
                wouldGoNegative ? "text-orange-600 dark:text-orange-400" : "text-foreground"
              )}
            >
              {balanceAfter!.toLocaleString("es-CL")} cr
            </span>
            {wouldGoNegative && (
              <span className="ml-1 text-orange-600 dark:text-orange-400">
                · saldo insuficiente
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
