/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Canonical Operation Coverage & Routing Metadata Registry
 *
 * Physically enumerates the 22 registered operations:
 * - 21 Product-reachable operations (100% covered)
 * - 1 Admin-only diagnostic operation (strictly excluded from Product coverage)
 *
 * Invariant: UNKNOWN_PRODUCT_OPERATION_FAILS_CLOSED_FOR_AIORCH_DECISION = True
 */

import { AI_OPERATION_KEYS, type AiOperationKey } from "@/lib/ai-orchestration/operation-keys";
import type { DataClassKey, ModalityType, ContextSizeClass, RouteDecisionInputEnvelope, RoutingEnvironment } from "./types";

export interface OperationRoutingDefinition {
  readonly operationKey: AiOperationKey;
  readonly productReachable: boolean;
  readonly adminOnly: boolean;
  readonly logicalRole: string;
  readonly defaultPrivacyClass: DataClassKey;
  readonly requiredCapabilities: readonly string[];
  readonly requiresStructuredOutput: boolean;
  readonly defaultModality: ModalityType;
  readonly defaultContextSizeClass: ContextSizeClass;
  readonly primaryDecisionKeyPrefix: string;
}

export const ADMIN_ONLY_DIAGNOSTIC_OPERATION = "admin.ai_diagnostic" as const;

/**
 * Total registered operations in the canonical system = 22.
 */
export const TOTAL_REGISTERED_OPERATIONS = AI_OPERATION_KEYS.length; // 22

/**
 * The 21 Product-reachable operations.
 */
export const PRODUCT_REACHABLE_OPERATIONS = AI_OPERATION_KEYS.filter(
  (op) => op !== ADMIN_ONLY_DIAGNOSTIC_OPERATION
);

export const ADMIN_ONLY_OPERATIONS_EXCLUDED = [ADMIN_ONLY_DIAGNOSTIC_OPERATION] as const;

/**
 * Authoritative physical routing table for all 22 operations.
 */
const CANONICAL_OPERATION_DEFINITIONS: Readonly<Record<AiOperationKey, OperationRoutingDefinition>> = Object.freeze({
  "monthly_planning.analyze_document": {
    operationKey: "monthly_planning.analyze_document",
    productReachable: true,
    adminOnly: false,
    logicalRole: "analyzer",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json", "multimodal"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "large",
    primaryDecisionKeyPrefix: "monthly_planning.analyze_document",
  },
  "monthly_planning.generate_weeks": {
    operationKey: "monthly_planning.generate_weeks",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "monthly_planning.generate_weeks",
  },
  "monthly_planning.generate_materials": {
    operationKey: "monthly_planning.generate_materials",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "monthly_planning.generate_materials",
  },
  "monthly_planning.adjust_material": {
    operationKey: "monthly_planning.adjust_material",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "monthly_planning.adjust_material",
  },
  "reports.generate": {
    operationKey: "reports.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "reports.generate",
  },
  "messages.generate": {
    operationKey: "messages.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "messages.generate",
  },
  "weekly_summary.generate": {
    operationKey: "weekly_summary.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "weekly_summary.generate",
  },
  "reinforcement.generate": {
    operationKey: "reinforcement.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "reinforcement.generate",
  },
  "test_prep.suggest_blueprint": {
    operationKey: "test_prep.suggest_blueprint",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "test_prep.suggest_blueprint",
  },
  "test_prep.generate_document": {
    operationKey: "test_prep.generate_document",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "test_prep.generate_document",
  },
  "test_prep.adjust_document": {
    operationKey: "test_prep.adjust_document",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "test_prep.adjust_document",
  },
  "test_prep.regenerate_section": {
    operationKey: "test_prep.regenerate_section",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "test_prep.regenerate_section",
  },
  "test_prep.rebuild_answers": {
    operationKey: "test_prep.rebuild_answers",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "test_prep.rebuild_answers",
  },
  "institutional_documents.generate": {
    operationKey: "institutional_documents.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "TEACHER_INTERNAL",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "institutional_documents.generate",
  },
  "evaluations.generate": {
    operationKey: "evaluations.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "evaluator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "evaluations.generate",
  },
  "evaluations.analyze_results": {
    operationKey: "evaluations.analyze_results",
    productReachable: true,
    adminOnly: false,
    logicalRole: "analyzer",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "evaluations.analyze_results",
  },
  "memory.generate": {
    operationKey: "memory.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "SENSITIVE_STUDENT",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "memory.generate",
  },
  "quality_checks.run": {
    operationKey: "quality_checks.run",
    productReachable: true,
    adminOnly: false,
    logicalRole: "validator",
    defaultPrivacyClass: "TEACHER_INTERNAL",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "quality_checks.run",
  },
  "question_bank.generate": {
    operationKey: "question_bank.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "PUBLIC_PEDAGOGICAL",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "question_bank.generate",
  },
  "resources.generate": {
    operationKey: "resources.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "PUBLIC_PEDAGOGICAL",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "medium",
    primaryDecisionKeyPrefix: "resources.generate",
  },
  "style.generate": {
    operationKey: "style.generate",
    productReachable: true,
    adminOnly: false,
    logicalRole: "generator",
    defaultPrivacyClass: "PUBLIC_PEDAGOGICAL",
    requiredCapabilities: ["text", "json"],
    requiresStructuredOutput: true,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "style.generate",
  },
  "admin.ai_diagnostic": {
    operationKey: "admin.ai_diagnostic",
    productReachable: false,
    adminOnly: true,
    logicalRole: "diagnostic",
    defaultPrivacyClass: "TEACHER_INTERNAL",
    requiredCapabilities: ["text"],
    requiresStructuredOutput: false,
    defaultModality: "text",
    defaultContextSizeClass: "small",
    primaryDecisionKeyPrefix: "admin.ai_diagnostic",
  },
});

/**
 * Mapping from Product AiOperationName (e.g. "monthly_planning_analyze")
 * to canonical AiOperationKey (e.g. "monthly_planning.analyze_document").
 */
const PRODUCT_OP_TO_CANONICAL_KEY: Readonly<Record<string, AiOperationKey>> = Object.freeze({
  monthly_planning_analyze: "monthly_planning.analyze_document",
  "monthly_planning.analyze_document": "monthly_planning.analyze_document",

  monthly_planning_generate_materials: "monthly_planning.generate_materials",
  "monthly_planning.generate_materials": "monthly_planning.generate_materials",
  "monthly_planning.generate_weeks": "monthly_planning.generate_weeks",

  monthly_planning_adjust_material: "monthly_planning.adjust_material",
  "monthly_planning.adjust_material": "monthly_planning.adjust_material",

  report_generate: "reports.generate",
  "reports.generate": "reports.generate",

  message_generate: "messages.generate",
  "messages.generate": "messages.generate",

  weekly_summary_generate: "weekly_summary.generate",
  "weekly_summary.generate": "weekly_summary.generate",

  reinforcement_generate: "reinforcement.generate",
  "reinforcement.generate": "reinforcement.generate",

  test_prep_suggest_blueprint: "test_prep.suggest_blueprint",
  "test_prep.suggest_blueprint": "test_prep.suggest_blueprint",

  test_prep_generate_document: "test_prep.generate_document",
  "test_prep.generate_document": "test_prep.generate_document",

  test_prep_adjust_document: "test_prep.adjust_document",
  "test_prep.adjust_document": "test_prep.adjust_document",

  test_prep_regenerate_section: "test_prep.regenerate_section",
  "test_prep.regenerate_section": "test_prep.regenerate_section",

  test_prep_rebuild_answers: "test_prep.rebuild_answers",
  "test_prep.rebuild_answers": "test_prep.rebuild_answers",

  institutional_document_generate: "institutional_documents.generate",
  "institutional_documents.generate": "institutional_documents.generate",

  grading_feedback: "evaluations.generate",
  "grading.feedback": "evaluations.generate",
  "evaluations.generate": "evaluations.generate",
  "evaluations.analyze_results": "evaluations.analyze_results",

  memory_generate: "memory.generate",
  "memory.generate": "memory.generate",

  quality_check: "quality_checks.run",
  "quality_checks.run": "quality_checks.run",

  question_bank_generate: "question_bank.generate",
  "question_bank.generate": "question_bank.generate",

  resource_generate: "resources.generate",
  "resources.generate": "resources.generate",

  style_generate: "style.generate",
  "style.generate": "style.generate",

  admin_diagnostic: "admin.ai_diagnostic",
  "admin.ai_diagnostic": "admin.ai_diagnostic",
});

/**
 * Resolves canonical routing definition for any operation identifier.
 * Throws if the operation is unknown (fail-closed).
 */
export function getOperationRoutingDefinition(operationIdentifier: string): OperationRoutingDefinition {
  if (!operationIdentifier || typeof operationIdentifier !== "string") {
    throw new Error(`INVALID_OPERATION: Operation identifier must be a non-empty string, got ${String(operationIdentifier)}`);
  }

  const canonicalKey = PRODUCT_OP_TO_CANONICAL_KEY[operationIdentifier.trim()];
  if (!canonicalKey) {
    throw new Error(`UNKNOWN_PRODUCT_OPERATION: Operation '${operationIdentifier}' is not registered (fail-closed)`);
  }

  const definition = CANONICAL_OPERATION_DEFINITIONS[canonicalKey];
  if (!definition) {
    throw new Error(`UNCONFIGURED_OPERATION: Definition missing for registered key '${canonicalKey}'`);
  }

  return definition;
}

/**
 * Returns true if the operation is registered and Product-reachable.
 */
export function isProductReachableOperation(operationIdentifier: string): boolean {
  try {
    const def = getOperationRoutingDefinition(operationIdentifier);
    return def.productReachable && !def.adminOnly;
  } catch {
    return false;
  }
}

/**
 * Builds a typed RouteDecisionInputEnvelope for any Product-reachable operation.
 * Guarantees that raw prompt/output is NOT present in the envelope.
 */
export function buildProductRouteDecisionEnvelope(input: {
  readonly operation: string;
  readonly environment?: RoutingEnvironment;
  readonly execution_mode?: string;
  readonly logical_role?: string;
  readonly hasImages?: boolean;
  readonly responseSchemaPresent?: boolean;
  readonly correlation_id?: string | null;
  readonly overrideDataClass?: DataClassKey | "UNKNOWN";
  readonly account_country?: string;
}): RouteDecisionInputEnvelope {
  const definition = getOperationRoutingDefinition(input.operation);

  if (definition.adminOnly) {
    throw new Error(`ADMIN_OPERATION_EXCLUDED: Operation '${input.operation}' is admin-diagnostic and excluded from Product route decisions`);
  }

  const environment: RoutingEnvironment = input.environment || "local";
  const execution_mode = input.execution_mode || "standard";
  const logical_role = input.logical_role || definition.logicalRole;
  const modality: ModalityType = input.hasImages ? "multimodal_image" : definition.defaultModality;
  const structured_output_required = input.responseSchemaPresent ?? definition.requiresStructuredOutput;
  const data_class = input.overrideDataClass ?? definition.defaultPrivacyClass;

  const requiredCapabilities = [...definition.requiredCapabilities];
  if (structured_output_required && !requiredCapabilities.includes("json")) {
    requiredCapabilities.push("json");
  }
  if (modality === "multimodal_image" && !requiredCapabilities.includes("multimodal")) {
    requiredCapabilities.push("multimodal");
  }

  return Object.freeze({
    operation_id: definition.operationKey,
    environment,
    execution_mode,
    logical_role,
    required_capabilities: Object.freeze(requiredCapabilities),
    data_class,
    modality,
    structured_output_required,
    context_size_class: definition.defaultContextSizeClass,
    correlation_id: input.correlation_id || null,
    account_country: input.account_country || "UNKNOWN",
  });
}
