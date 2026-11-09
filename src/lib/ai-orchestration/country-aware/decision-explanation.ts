/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Decision Explanation & Provenance Authority (No Black Box)
 *
 * Formats fully reconstructible, machine-readable decision explanation records.
 * Strictly guarantees that no raw prompts, raw outputs, attachments, or student PII
 * are stored in decision explanations.
 */

import type {
  DecisionExplanationRecord,
  CandidateEvaluationTrace,
  ManualOverrideEvaluation,
  DecisionReasonCode,
} from "./types";
import type { AiTransportId } from "@/lib/ai-orchestration/types";

export interface BuildDecisionExplanationInput {
  readonly decision_id?: string;
  readonly environment: "local" | "staging" | "production";
  readonly country_code: string;
  readonly region_code: string;
  readonly country_policy_version?: number;
  readonly module_key: string;
  readonly operation: string;
  readonly task_class: string;
  readonly step_role: string;
  readonly privacy_class: string;
  readonly required_capabilities: readonly string[];
  readonly candidates_before_filter_count: number;
  readonly candidate_evaluations: readonly CandidateEvaluationTrace[];
  readonly manual_override_evaluation?: ManualOverrideEvaluation;
  readonly selected_candidate_id: string | null;
  readonly selected_model: string;
  readonly selected_provider: string;
  readonly selected_transport: AiTransportId;
  readonly selected_route_identity: string;
  readonly backup_routes?: readonly {
    readonly provider: string;
    readonly model: string;
    readonly transport: AiTransportId;
    readonly route_identity: string;
  }[];
  readonly final_reason_codes: readonly DecisionReasonCode[];
  readonly policy_version: number;
  readonly portfolio_version?: string | null;
}

/**
 * Builds a standardized decision explanation record.
 */
export function buildDecisionExplanation(
  input: BuildDecisionExplanationInput
): DecisionExplanationRecord {
  const explanation: DecisionExplanationRecord = {
    decision_id: input.decision_id || `dec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    environment: input.environment,
    country_code: input.country_code.toUpperCase(),
    region_code: input.region_code.toUpperCase(),
    country_policy_version: input.country_policy_version ?? 1,
    module_key: input.module_key,
    operation: input.operation,
    task_class: input.task_class,
    step_role: input.step_role,
    privacy_class: input.privacy_class,
    required_capabilities: [...input.required_capabilities],
    candidates_before_filter_count: input.candidates_before_filter_count,
    candidate_evaluations: [...input.candidate_evaluations],
    manual_override_evaluation: input.manual_override_evaluation,
    selected_candidate_id: input.selected_candidate_id,
    selected_model: input.selected_model,
    selected_provider: input.selected_provider,
    selected_transport: input.selected_transport,
    selected_route_identity: input.selected_route_identity,
    backup_routes: input.backup_routes ? [...input.backup_routes] : [],
    final_reason_codes: [...input.final_reason_codes],
    policy_version: input.policy_version,
    portfolio_version: input.portfolio_version || null,
    created_at: new Date().toISOString(),
  };

  assertExplanationDataSafety(explanation);
  return explanation;
}

/**
 * Verifies that a decision explanation contains zero raw prompts,
 * raw outputs, attachments, or PII.
 */
export function assertExplanationDataSafety(
  explanation: DecisionExplanationRecord
): void {
  const serialized = JSON.stringify(explanation);

  // Forbidden fields / sensitive payload patterns
  const forbiddenKeys = [
    '"prompt"',
    '"raw_prompt"',
    '"user_prompt"',
    '"system_prompt"',
    '"raw_output"',
    '"response_text"',
    '"attachments"',
    '"student_name"',
    '"student_id"',
    '"rut"',
  ];

  for (const key of forbiddenKeys) {
    if (serialized.toLowerCase().includes(key)) {
      throw new Error(`Decision explanation contains forbidden data safety key: ${key}`);
    }
  }
}
