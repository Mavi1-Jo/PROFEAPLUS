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
    <div className={cn("rounded-md border bg-muted/30 px-3 py-2 flex items-start gap-2.5 text-xs text-muted-foreground", className)}>
      <div className="flex flex-col gap-0.5 leading-relaxed">
        <span>La IA generará una propuesta para que puedas revisarla antes de usarla.</span>
      </div>
    </div>
  );
}
