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
