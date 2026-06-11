"use client";

import type { AiCreditsUiState } from "@/app/actions/ai-credits-ui";

// ── Helpers ──────────────────────────────────────────────────────────────────


// ── Component ────────────────────────────────────────────────────────────────

interface AiCreditsBarProps {
  state: AiCreditsUiState;
}

export function AiCreditsBar(_props: AiCreditsBarProps) {
  // Créditos visibles ocultos por migración PROFEA+ 16.2
  return null;
}
