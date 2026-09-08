/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Physical Routing Keys Derivation Engine & Snapshot
 *
 * Derives the exact reachable routing keys from Product AI operations
 * and planAiPipeline step topology.
 */

import { AI_OPERATION_KEYS, type AiOperationKey } from "@/lib/ai-orchestration/operation-keys";
import type { BenchmarkAiMode, BenchmarkStepRole, BenchmarkRoutingKey } from "./types";

// The 20 optimizer-eligible operations (evaluations.* are quarantined)
export const OPTIMIZER_ELIGIBLE_OPERATIONS: readonly AiOperationKey[] = AI_OPERATION_KEYS.filter(
  (op) => op !== "evaluations.generate" && op !== "evaluations.analyze_results"
);

export const SUPPORTED_AI_MODES: readonly BenchmarkAiMode[] = ["ahorro", "standard", "completo"];

export const REACHABLE_STEP_ROLES: readonly BenchmarkStepRole[] = ["generator", "reviewer", "finalizer"];

// Multi-step reviewed/validated operations based on Product pipeline resolution
const MULTI_STEP_OPERATIONS = new Set<AiOperationKey>([
  "monthly_planning.generate_materials",
  "monthly_planning.analyze_document",
  "reports.generate",
  "test_prep.generate_document",
  "institutional_documents.generate",
  "quality_checks.run",
]);

/**
 * Derives the reachable step roles for a given operation and AI depth mode
 * based on physical Product orchestrator pipeline planning.
 */
export function getReachableStepRolesForOperationMode(
  operationKey: AiOperationKey,
  aiMode: BenchmarkAiMode
): readonly BenchmarkStepRole[] {
  if (!OPTIMIZER_ELIGIBLE_OPERATIONS.includes(operationKey)) {
    return [];
  }

  const isMultiStep = MULTI_STEP_OPERATIONS.has(operationKey);

  if (aiMode === "ahorro") {
    // Ahorro mode always executes a single generator pass
    return ["generator"];
  }

  if (aiMode === "standard") {
    // Standard mode executes reviewed passes (generator + reviewer) for multi-step ops,
    // and single generator pass for standard operations.
    return isMultiStep ? ["generator", "reviewer"] : ["generator"];
  }

  if (aiMode === "completo") {
    // Completo mode executes validated passes (generator + reviewer + finalizer) for multi-step ops,
    // and single generator pass for single-shot operations.
    return isMultiStep ? ["generator", "reviewer", "finalizer"] : ["generator"];
  }

  return ["generator"];
}

/**
 * Mechanically derives the exact set of physical routing keys across all
 * eligible AI operations and their reachable pipeline step roles.
 */
export function derivePhysicalBenchmarkRoutingKeys(): readonly BenchmarkRoutingKey[] {
  const keys: BenchmarkRoutingKey[] = [];

  for (const op of OPTIMIZER_ELIGIBLE_OPERATIONS) {
    for (const mode of SUPPORTED_AI_MODES) {
      const roles = getReachableStepRolesForOperationMode(op, mode);
      for (const role of roles) {
        keys.push(`${op}:${mode}:${role}`);
      }
    }
  }

  return Object.freeze(keys);
}

/**
 * Parses a string into a validated BenchmarkRoutingKey if valid.
 */
export function parseBenchmarkRoutingKey(key: string): {
  readonly valid: boolean;
  readonly operationKey?: AiOperationKey;
  readonly aiMode?: BenchmarkAiMode;
  readonly stepRole?: BenchmarkStepRole;
} {
  const parts = key.split(":");
  if (parts.length !== 3) {
    return { valid: false };
  }

  const [op, mode, role] = parts;
  if (!OPTIMIZER_ELIGIBLE_OPERATIONS.includes(op as AiOperationKey)) {
    return { valid: false };
  }

  if (!SUPPORTED_AI_MODES.includes(mode as BenchmarkAiMode)) {
    return { valid: false };
  }

  if (!REACHABLE_STEP_ROLES.includes(role as BenchmarkStepRole)) {
    return { valid: false };
  }

  const reachableRoles = getReachableStepRolesForOperationMode(
    op as AiOperationKey,
    mode as BenchmarkAiMode
  );

  if (!reachableRoles.includes(role as BenchmarkStepRole)) {
    return { valid: false };
  }

  return {
    valid: true,
    operationKey: op as AiOperationKey,
    aiMode: mode as BenchmarkAiMode,
    stepRole: role as BenchmarkStepRole,
  };
}
