/**
 * PROFE A+ — Causality & Cycle Safety Manager
 * Frozen Architecture Reference: A00V15R1
 */

export const DEFAULT_MAX_AUTOMATION_DEPTH = 3;

export interface CausalityMetadata {
  causation_id?: string | null;
  correlation_id: string;
  origin_automation_execution_id?: string | null;
  automation_depth: number;
}

export function validateCausalityAndDepth(
  metadata: CausalityMetadata,
  maxDepth = DEFAULT_MAX_AUTOMATION_DEPTH
): void {
  if (!metadata.correlation_id || !metadata.correlation_id.trim()) {
    throw new Error('INVALID_CAUSALITY: correlation_id is required for all automation events and executions.');
  }

  if (metadata.automation_depth < 0) {
    throw new Error('INVALID_CAUSALITY: automation_depth cannot be negative.');
  }

  if (metadata.automation_depth > maxDepth) {
    throw new Error(
      `RECURSION_DEPTH_EXCEEDED: Event automation depth (${metadata.automation_depth}) exceeds maximum configured ceiling of ${maxDepth}.`
    );
  }
}

export function detectCycleInCausationChain(
  currentExecutionId: string,
  causationChain: string[]
): boolean {
  if (causationChain.includes(currentExecutionId)) {
    return true; // Direct or indirect recursion detected
  }
  return false;
}
