// Server-only helper for gradual AI Credits rollout.
// Do not import from client components.

import type { CreditMode } from "@/lib/credits";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import type { RunWithProfeaUsageResult } from "@/lib/profea-usage";

export type RunWithAiCreditsResult<T> = RunWithProfeaUsageResult<T>;

// Wraps an AI call. Temporarily delegates to the PROFEA+ bridge
// to avoid blocking AI generation by credit balance, while maintaining
// full compatibility with existing modules.
export async function runWithAiCredits<T>(input: {
  userId: string;
  operationType: string;
  legacyEventType: string;
  idempotencyKey?: string;
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>;
}): Promise<RunWithAiCreditsResult<T>> {
  // Delegate entirely to the new transient bridge without consuming credits
  return runWithProfeaUsage(input);
}
