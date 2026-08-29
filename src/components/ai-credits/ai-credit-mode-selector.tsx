"use client";

import { AiModeSelector, type AiMode } from "@/components/ai-mode-selector";

// ── Types (Preserved for backwards compatibility with callers) ────────────────
export type CreditMode = AiMode;

export interface AiCreditModeSelectorProps {
  selectedMode: CreditMode;
  onModeChange: (mode: CreditMode) => void;
  hasAhorroMode?: boolean;
  hasCompletoMode?: boolean;
  className?: string;
}

// ── Backwards-Compatible Adapter ─────────────────────────────────────────────
// Delegates user-facing AI mode selection to canonical AiModeSelector.
// Legacy credit-gating props (hasAhorroMode, hasCompletoMode) are accepted
// for API compatibility but do NOT gate or hide canonical AI modes from users.
export function AiCreditModeSelector({
  selectedMode,
  onModeChange,
  className,
}: AiCreditModeSelectorProps) {
  return (
    <AiModeSelector
      selectedMode={selectedMode}
      onModeChange={onModeChange}
      className={className}
    />
  );
}
