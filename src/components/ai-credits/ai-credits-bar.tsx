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
  // Créditos visibles ocultos por migración PROFEA+ 16.2
  return null;
}
