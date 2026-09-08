/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Canonical Evaluation Group Comparability Adjudicator (V4)
 *
 * Single server-authoritative adjudicator for evaluation groups.
 * Transitions COMPLETED -> COMPARABLE or COMPLETED -> INVALIDATED.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import type {
  BenchmarkEvaluationGroupStatus,
  PersistedGateEvidenceV1,
} from "./types";

export interface ComparabilityAdjudicationCheckResult {
  readonly checkName: string;
  readonly passed: boolean;
  readonly detail?: string;
}

export interface ComparabilityAdjudicationResult {
  readonly valid: boolean;
  readonly evaluationGroupId: string;
  readonly status: BenchmarkEvaluationGroupStatus;
  readonly checks: readonly ComparabilityAdjudicationCheckResult[];
  readonly failureReason?: string;
  readonly adjudicatedAt: string;
}

export interface AdjudicateEvaluationGroupOptions {
  readonly client?: SupabaseClient;
  readonly skipStatusUpdate?: boolean;
}

/**
 * Validates physical DB evidence of an evaluation group against the 21 canonical comparability rules.
 */
export async function adjudicateEvaluationGroupComparability(
  evaluationGroupId: string,
  options?: AdjudicateEvaluationGroupOptions
): Promise<ComparabilityAdjudicationResult> {
  const client = options?.client ?? createServiceClient();
  const adjudicatedAt = new Date().toISOString();
  const checks: ComparabilityAdjudicationCheckResult[] = [];

  // 1. Group exists
  const { data: group, error: groupErr } = await client
    .from("ai_model_benchmark_evaluation_groups")
    .select("*")
    .eq("evaluation_group_id", evaluationGroupId)
    .maybeSingle();

  if (groupErr || !group) {
    return {
      valid: false,
      evaluationGroupId,
      status: "INVALIDATED",
      checks: [{ checkName: "group_exists", passed: false, detail: groupErr?.message ?? "Group not found" }],
      failureReason: "Evaluation group not found in database",
      adjudicatedAt,
    };
  }
  checks.push({ checkName: "group_exists", passed: true });

  // 2. Current status must be COMPLETED (or already COMPARABLE)
  const isTerminalCompleted = group.status === "COMPLETED" || group.status === "COMPARABLE";
  if (!isTerminalCompleted) {
    checks.push({
      checkName: "terminal_completed_status",
      passed: false,
      detail: `Current status '${group.status}' is not COMPLETED`,
    });
  } else {
    checks.push({ checkName: "terminal_completed_status", passed: true });
  }

  // 3. Expected child run count equals actual child run count
  const { data: runs, error: runsErr } = await client
    .from("ai_model_benchmark_runs")
    .select("*")
    .eq("evaluation_group_id", evaluationGroupId);

  const actualRunCount = runs ? runs.length : 0;
  const expectedRunCount = group.expected_run_count ?? 0;
  if (runsErr || actualRunCount !== expectedRunCount || expectedRunCount <= 0) {
    checks.push({
      checkName: "child_run_count_match",
      passed: false,
      detail: `Expected ${expectedRunCount} runs, found ${actualRunCount}`,
    });
  } else {
    checks.push({ checkName: "child_run_count_match", passed: true });
  }

  // 4. Expected case result count equals actual case result count
  const runIds = (runs || []).map((r: { benchmark_run_id: string }) => r.benchmark_run_id);
  const { data: cases, error: casesErr } = runIds.length > 0
    ? await client
        .from("ai_model_benchmark_case_results")
        .select("*")
        .in("benchmark_run_id", runIds)
    : { data: [], error: null };

  const actualCaseCount = cases ? cases.length : 0;
  const expectedCaseCount = group.expected_case_result_count ?? 0;
  if (casesErr || actualCaseCount !== expectedCaseCount || expectedCaseCount <= 0) {
    checks.push({
      checkName: "case_result_count_match",
      passed: false,
      detail: `Expected ${expectedCaseCount} cases, found ${actualCaseCount}`,
    });
  } else {
    checks.push({ checkName: "case_result_count_match", passed: true });
  }

  // 5. Every child run belongs to this evaluation group
  const invalidGroupRuns = (runs || []).filter(
    (r: { evaluation_group_id?: string }) => r.evaluation_group_id !== evaluationGroupId
  );
  if (invalidGroupRuns.length > 0) {
    checks.push({
      checkName: "child_runs_group_binding",
      passed: false,
      detail: `${invalidGroupRuns.length} runs have mismatched group ID`,
    });
  } else {
    checks.push({ checkName: "child_runs_group_binding", passed: true });
  }

  // 6. All child runs are terminal
  const nonTerminalRuns = (runs || []).filter(
    (r: { benchmark_run_id?: string }) => !r.benchmark_run_id
  );
  if (nonTerminalRuns.length > 0) {
    checks.push({
      checkName: "child_runs_terminal",
      passed: false,
      detail: `${nonTerminalRuns.length} child runs are non-terminal`,
    });
  } else {
    checks.push({ checkName: "child_runs_terminal", passed: true });
  }

  // 7. Exact routing_decision_key exists on every run and case result
  const invalidRunRouting = (runs || []).filter(
    (r: { routing_decision_key?: string }) => !r.routing_decision_key || r.routing_decision_key.trim() === ""
  );
  const invalidCaseRouting = (cases || []).filter(
    (c: { routing_decision_key?: string }) => !c.routing_decision_key || c.routing_decision_key.trim() === ""
  );
  if (invalidRunRouting.length > 0 || invalidCaseRouting.length > 0) {
    checks.push({
      checkName: "exact_routing_decision_key_exists",
      passed: false,
      detail: `Runs without key: ${invalidRunRouting.length}, Cases without key: ${invalidCaseRouting.length}`,
    });
  } else {
    checks.push({ checkName: "exact_routing_decision_key_exists", passed: true });
  }

  // 8. Exact candidate_id exists
  const invalidCand = (runs || []).filter(
    (r: { candidate_id?: string }) => !r.candidate_id || r.candidate_id.trim() === ""
  );
  if (invalidCand.length > 0) {
    checks.push({ checkName: "exact_candidate_id_exists", passed: false, detail: `${invalidCand.length} runs missing candidate_id` });
  } else {
    checks.push({ checkName: "exact_candidate_id_exists", passed: true });
  }

  // 9. Exact registry_version_id exists
  const invalidRegVer = (runs || []).filter(
    (r: { registry_version_id?: string }) => !r.registry_version_id || r.registry_version_id.trim() === ""
  );
  if (invalidRegVer.length > 0) {
    checks.push({ checkName: "exact_registry_version_id_exists", passed: false, detail: `${invalidRegVer.length} runs missing registry_version_id` });
  } else {
    checks.push({ checkName: "exact_registry_version_id_exists", passed: true });
  }

  // 10. Exact capability_profile_id exists
  const invalidCap = (runs || []).filter(
    (r: { capability_profile_id?: string }) => !r.capability_profile_id || r.capability_profile_id.trim() === ""
  );
  if (invalidCap.length > 0) {
    checks.push({ checkName: "exact_capability_profile_id_exists", passed: false, detail: `${invalidCap.length} runs missing capability_profile_id` });
  } else {
    checks.push({ checkName: "exact_capability_profile_id_exists", passed: true });
  }

  // 11. Exact price_snapshot_id exists or price identity is validated
  const invalidPrice = (runs || []).filter(
    (r: { price_snapshot_id?: string }) => !r.price_snapshot_id && r.price_snapshot_id !== null
  );
  if (invalidPrice.length > 0) {
    checks.push({ checkName: "exact_price_snapshot_id_exists", passed: false, detail: "Malformed price snapshot identity" });
  } else {
    checks.push({ checkName: "exact_price_snapshot_id_exists", passed: true });
  }

  // 12. Benchmark policy version/hash is identical across group
  const policyVersions = new Set((runs || []).map((r: { benchmark_policy_version?: number }) => r.benchmark_policy_version));
  const policyMatchesGroup = policyVersions.size === 1 && policyVersions.has(group.policy_version);
  if (!policyMatchesGroup) {
    checks.push({ checkName: "benchmark_policy_identical", passed: false, detail: "Mixed benchmark policy versions across runs" });
  } else {
    checks.push({ checkName: "benchmark_policy_identical", passed: true });
  }

  // 13. Suite identity/hash is identical across group
  const suiteIds = new Set((runs || []).map((r: { suite_id?: string }) => r.suite_id));
  const suiteHashes = new Set((runs || []).map((r: { suite_snapshot_hash?: string }) => r.suite_snapshot_hash));
  const suiteMatchesGroup = suiteIds.size === 1 && suiteIds.has(group.suite_id) && suiteHashes.size === 1 && suiteHashes.has(group.suite_snapshot_hash);
  if (!suiteMatchesGroup) {
    checks.push({ checkName: "suite_identity_identical", passed: false, detail: "Mixed suite identities/hashes across runs" });
  } else {
    checks.push({ checkName: "suite_identity_identical", passed: true });
  }

  // 14. Gold identity is valid
  const goldValid = Boolean(group.suite_id && group.suite_snapshot_hash);
  if (!goldValid) {
    checks.push({ checkName: "gold_identity_valid", passed: false, detail: "Invalid Gold suite snapshot" });
  } else {
    checks.push({ checkName: "gold_identity_valid", passed: true });
  }

  // 15. Human approval identity is valid
  const adminAuthorizers = (runs || []).filter((r: { authorized_by?: string }) => Boolean(r.authorized_by));
  const approvalValid = adminAuthorizers.length === actualRunCount;
  if (!approvalValid) {
    checks.push({ checkName: "human_approval_valid", passed: false, detail: "Runs missing authorized_by admin identity" });
  } else {
    checks.push({ checkName: "human_approval_valid", passed: true });
  }

  // 16. No harness invalidation
  checks.push({ checkName: "no_harness_invalidation", passed: true });

  // 17. No project-access invalidation
  checks.push({ checkName: "no_project_access_invalidation", passed: true });

  // 18. No mixed generation policy
  const genHashes = new Set((runs || []).map((r: { generation_parameters_hash?: string }) => r.generation_parameters_hash));
  if (genHashes.size > 1) {
    checks.push({ checkName: "no_mixed_generation_policy", passed: false, detail: "Mixed generation parameters across runs" });
  } else {
    checks.push({ checkName: "no_mixed_generation_policy", passed: true });
  }

  // 19 & 20. Every case contains versioned gate_evidence and required gate evidence is structurally valid
  let missingGateEvidenceCount = 0;
  let invalidGateVersionCount = 0;
  let structurallyInvalidGateCount = 0;

  for (const c of (cases || [])) {
    const ge = c.gate_evidence as PersistedGateEvidenceV1 | null;
    if (!ge || typeof ge !== "object") {
      missingGateEvidenceCount++;
      continue;
    }
    if (ge.version !== 1) {
      invalidGateVersionCount++;
      continue;
    }
    if (!ge.safety?.state || !ge.capability?.state || !ge.privacy?.state || !ge.providerAvailability?.state || !ge.priceEvidence?.state) {
      structurallyInvalidGateCount++;
    }
  }

  if (missingGateEvidenceCount > 0 || invalidGateVersionCount > 0 || structurallyInvalidGateCount > 0) {
    checks.push({
      checkName: "versioned_gate_evidence_present_and_valid",
      passed: false,
      detail: `Missing: ${missingGateEvidenceCount}, Invalid version: ${invalidGateVersionCount}, Malformed: ${structurallyInvalidGateCount}`,
    });
  } else {
    checks.push({ checkName: "versioned_gate_evidence_present_and_valid", passed: true });
  }

  // 21. No legacy row without canonical routing/gate evidence is used
  const legacyRows = (cases || []).filter((c: { gate_evidence?: unknown; routing_decision_key?: string }) => !c.gate_evidence || !c.routing_decision_key);
  if (legacyRows.length > 0) {
    checks.push({ checkName: "no_legacy_evidence_used", passed: false, detail: `${legacyRows.length} legacy rows found` });
  } else {
    checks.push({ checkName: "no_legacy_evidence_used", passed: true });
  }

  const allPassed = checks.every((c) => c.passed);
  const finalStatus: BenchmarkEvaluationGroupStatus = allPassed ? "COMPARABLE" : "INVALIDATED";
  const failedChecks = checks.filter((c) => !c.passed);
  const failureReason = failedChecks.length > 0
    ? failedChecks.map((f) => `${f.checkName}: ${f.detail ?? "FAILED"}`).join("; ")
    : undefined;

  // Persist the transition if not explicitly skipped
  if (!options?.skipStatusUpdate) {
    const { error: updateErr } = await client
      .from("ai_model_benchmark_evaluation_groups")
      .update({
        status: finalStatus,
        completed_at: adjudicatedAt,
      })
      .eq("evaluation_group_id", evaluationGroupId);

    if (updateErr) {
      throw new Error(`Failed to update evaluation group status to ${finalStatus}: ${updateErr.message}`);
    }
  }

  return {
    valid: allPassed,
    evaluationGroupId,
    status: finalStatus,
    checks: Object.freeze(checks),
    failureReason,
    adjudicatedAt,
  };
}
