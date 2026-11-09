/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO)
 * Explicit & Exhaustive Routing Operation Mapper
 *
 * Resolves routing decision keys / operation keys to canonical Product AiOperationName.
 * Invariant: Fail-closed on unknown operations. Zero string replacements / unsafe casts.
 */

import type { AiOperationName } from "@/lib/ai/provider-gateway";

/**
 * Mapping table from canonical routing operation prefixes to AiOperationName.
 */
const CANONICAL_OPERATION_MAP: Readonly<Record<string, AiOperationName>> = Object.freeze({
  "reinforcement.generate": "reinforcement_generate",
  "question_bank.generate": "question_bank_generate",
  "monthly_planning.analyze_document": "monthly_planning_analyze",
  "monthly_planning.generate_materials": "monthly_planning_generate_materials",
  "monthly_planning.generate_weeks": "monthly_planning_generate_materials",
  "monthly_planning.adjust_material": "monthly_planning_adjust_material",
  "reports.generate": "report_generate",
  "report.generate": "report_generate",
  "messages.generate": "message_generate",
  "message.generate": "message_generate",
  "weekly_summary.generate": "weekly_summary_generate",
  "test_prep.suggest_blueprint": "test_prep_suggest_blueprint",
  "test_prep.generate_document": "test_prep_generate_document",
  "test_prep.adjust_document": "test_prep_adjust_document",
  "test_prep.regenerate_section": "test_prep_regenerate_section",
  "test_prep.rebuild_answers": "test_prep_rebuild_answers",
  "institutional_documents.generate": "institutional_document_generate",
  "institutional_document.generate": "institutional_document_generate",
  "memory.generate": "memory_generate",
  "quality_checks.run": "quality_check",
  "quality_check": "quality_check",
  "grading.feedback": "grading_feedback",
  "grading.evaluate": "grading_feedback",
  "resources.generate": "resource_generate",
  "resource.generate": "resource_generate",
  "style.generate": "style_generate",
  "admin.ai_diagnostic": "admin_diagnostic",
});

/**
 * Resolves a routing decision key (e.g. "monthly_planning.analyze_document:ahorro:generator")
 * to the canonical Product AiOperationName ("monthly_planning_analyze").
 *
 * Throws an Error if the operation is unknown (fail closed).
 */
export function resolveCanonicalAiOperation(routingDecisionKey: string): AiOperationName {
  if (!routingDecisionKey || typeof routingDecisionKey !== "string") {
    throw new Error(`INVALID_ROUTING_KEY: Expected non-empty string, got ${String(routingDecisionKey)}`);
  }

  const parts = routingDecisionKey.trim().split(":");
  const operationPrefix = parts[0]?.trim();

  if (!operationPrefix) {
    throw new Error(`INVALID_ROUTING_KEY_FORMAT: No operation prefix found in "${routingDecisionKey}"`);
  }

  const resolved = CANONICAL_OPERATION_MAP[operationPrefix];
  if (!resolved) {
    throw new Error(`UNKNOWN_ROUTING_OPERATION: Operation "${operationPrefix}" cannot be mapped to any canonical AiOperationName (fail-closed)`);
  }

  return resolved;
}

/**
 * Evaluates whether an operation is classified as sensitive and requires
 * teacher review and safe context derivation.
 */
export function isOperationSensitive(operationName: AiOperationName): boolean {
  const sensitiveOperations: readonly AiOperationName[] = [
    "reinforcement_generate",
    "message_generate",
    "report_generate",
    "weekly_summary_generate",
    "monthly_planning_analyze",
    "monthly_planning_generate_materials",
    "monthly_planning_adjust_material",
    "institutional_document_generate",
    "test_prep_suggest_blueprint",
    "test_prep_generate_document",
    "test_prep_adjust_document",
    "test_prep_regenerate_section",
    "test_prep_rebuild_answers",
    "grading_feedback",
    "memory_generate",
  ];
  return sensitiveOperations.includes(operationName);
}
