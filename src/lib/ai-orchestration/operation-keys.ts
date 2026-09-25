export const AI_OPERATION_KEYS = [
  "monthly_planning.analyze_document",
  "monthly_planning.generate_weeks",
  "monthly_planning.generate_materials",
  "monthly_planning.adjust_material",

  "reports.generate",

  "messages.generate",

  "weekly_summary.generate",

  "reinforcement.generate",

  "test_prep.suggest_blueprint",
  "test_prep.generate_document",
  "test_prep.adjust_document",
  "test_prep.regenerate_section",
  "test_prep.rebuild_answers",

  "institutional_documents.generate",

  "evaluations.generate",
  "evaluations.analyze_results",

  "memory.generate",
  "quality_checks.run",
  "question_bank.generate",
  "resources.generate",
  "style.generate",
  "admin.ai_diagnostic",
] as const;

export type AiOperationKey = (typeof AI_OPERATION_KEYS)[number];

export function isAiOperationKey(value: string): value is AiOperationKey {
  return AI_OPERATION_KEYS.includes(value as AiOperationKey);
}

export function getAiOperationModule(operationKey: AiOperationKey): string {
  return operationKey.split(".")[0];
}

export const SENSITIVE_AI_OPERATION_KEYS = new Set<string>([
  "monthly_planning.analyze_document",
  "monthly_planning.generate_weeks",
  "monthly_planning.generate_materials",
  "monthly_planning.adjust_material",
  "reports.generate",
  "messages.generate",
  "weekly_summary.generate",
  "reinforcement.generate",
  "test_prep.suggest_blueprint",
  "test_prep.generate_document",
  "test_prep.adjust_document",
  "test_prep.regenerate_section",
  "test_prep.rebuild_answers",
  "institutional_documents.generate",
  "evaluations.generate",
  "evaluations.analyze_results",
  "memory.generate",
  // Legacy aliases supported by product runtime
  "monthly_planning_analyze",
  "monthly_plan_analyze",
  "monthly_planning_generate_materials",
  "monthly_plan_week_materials",
  "monthly_planning_adjust_material",
  "monthly_plan_adjust_material",
  "report_generate",
  "message_generate",
  "message_from_task",
  "message_from_alert",
  "weekly_summary_generate",
  "reinforcement_generate",
  "test_prep_suggest_blueprint",
  "test_prep_generate_document",
  "test_prep_adjust_document",
  "test_prep_regenerate_section",
  "test_prep_rebuild_answers",
  "institutional_document_generate",
  "institutional_doc_generate",
  "grading_feedback",
  "memory_generate",
  "student_memory_generate",
]);

export function isSensitiveAiOperation(operationKey: string): boolean {
  return SENSITIVE_AI_OPERATION_KEYS.has(operationKey);
}
