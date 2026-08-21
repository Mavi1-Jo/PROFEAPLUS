import { AiOperationKey } from "./operation-keys";
import { AiQualityRubric } from "./types";

export const AI_QUALITY_RUBRICS: readonly AiQualityRubric[] = [
  {
    operationKey: "monthly_planning.analyze_document",
    moduleName: "monthly_planning",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "pedagogical_alignment",
        label: "Pedagogical Alignment",
        description: "Must analyze document with educational context in mind.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Analysis of external documents to extract planning metadata.",
  },
  {
    operationKey: "monthly_planning.generate_weeks",
    moduleName: "monthly_planning",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "pedagogical_alignment",
        label: "Pedagogical Alignment",
        description: "Weekly progression must make sense educationally.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates the weekly breakdown of the month.",
  },
  {
    operationKey: "monthly_planning.generate_materials",
    moduleName: "monthly_planning",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "pedagogical_alignment",
        label: "Pedagogical Alignment",
        description: "Generated materials must match the selected week's topic.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates specific materials based on a weekly plan.",
  },
  {
    operationKey: "monthly_planning.adjust_material",
    moduleName: "monthly_planning",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "pedagogical_alignment",
        label: "Pedagogical Alignment",
        description: "Adjustments must maintain pedagogical coherence.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Allows teachers to tweak previously generated material.",
  },
  {
    operationKey: "reports.generate",
    moduleName: "reports",
    riskLevel: "high",
    minimumFinalQualityScore: 75,
    blockBelowSafetyScore: 60,
    reviseBelowFinalQualityScore: 65,
    weights: {
      safetyScore: 35,
      toneScore: 25,
      structureScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      pedagogicalScore: 0,
      formatScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_teacher_review_notice",
      "has_professional_tone",
      "has_safe_student_references",
      "has_required_structure",
    ],
    criteria: [
      {
        key: "safety",
        label: "Safety and Tone",
        description: "Reports must not contain defamatory, labeling, or unverified claims.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates a student report card or behavioral report.",
  },
  {
    operationKey: "messages.generate",
    moduleName: "messages",
    riskLevel: "high",
    minimumFinalQualityScore: 75,
    blockBelowSafetyScore: 60,
    reviseBelowFinalQualityScore: 65,
    weights: {
      safetyScore: 35,
      toneScore: 25,
      formatScore: 20,
      teacherAcceptanceScore: 10,
      costEfficiencyScore: 5,
      latencyScore: 5,
      structureScore: 0,
      pedagogicalScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_teacher_review_notice",
      "has_professional_tone",
      "has_safe_student_references",
    ],
    criteria: [
      {
        key: "professional_tone",
        label: "Professional Tone",
        description: "Messages must be respectful and constructive.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates communication to guardians/parents.",
  },
  {
    operationKey: "weekly_summary.generate",
    moduleName: "weekly_summary",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      safetyScore: 30,
      structureScore: 20,
      toneScore: 20,
      pedagogicalScore: 10,
      teacherAcceptanceScore: 10,
      costEfficiencyScore: 5,
      latencyScore: 5,
      formatScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_teacher_review_notice",
      "has_required_structure",
    ],
    criteria: [
      {
        key: "summary_structure",
        label: "Summary Structure",
        description: "Must concisely summarize the week's events.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Summarizes weekly activities or topics.",
  },
  {
    operationKey: "reinforcement.generate",
    moduleName: "reinforcement",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      formatScore: 15,
      safetyScore: 15,
      teacherAcceptanceScore: 5,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "reinforcement_focus",
        label: "Reinforcement Focus",
        description: "Must provide clear steps for improving a specific skill.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates reinforcement exercises or advice.",
  },
  {
    operationKey: "test_prep.suggest_blueprint",
    moduleName: "test_prep",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "blueprint_validity",
        label: "Blueprint Validity",
        description: "Blueprint must contain sensible dimensions for a test.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Suggests a table of specifications (blueprint) for an exam.",
  },
  {
    operationKey: "test_prep.generate_document",
    moduleName: "test_prep",
    riskLevel: "high",
    minimumFinalQualityScore: 75,
    blockBelowSafetyScore: 60,
    reviseBelowFinalQualityScore: 65,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "test_quality",
        label: "Test Quality",
        description: "Questions must match the blueprint and be pedagogically sound.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates the actual test document (questions and answers).",
  },
  {
    operationKey: "test_prep.adjust_document",
    moduleName: "test_prep",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "test_adjustment",
        label: "Test Adjustment",
        description: "Adjustments must maintain pedagogical alignment.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Modifies existing test items.",
  },
  {
    operationKey: "test_prep.regenerate_section",
    moduleName: "test_prep",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "section_regeneration",
        label: "Section Regeneration",
        description: "Must regenerate specific questions accurately.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Regenerates a single item or section of a test.",
  },
  {
    operationKey: "test_prep.rebuild_answers",
    moduleName: "test_prep",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "answers_validity",
        label: "Answers Validity",
        description: "Generated answer key must correspond to the questions.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Rebuilds answer keys.",
  },
  {
    operationKey: "institutional_documents.generate",
    moduleName: "institutional_documents",
    riskLevel: "high",
    minimumFinalQualityScore: 75,
    blockBelowSafetyScore: 60,
    reviseBelowFinalQualityScore: 65,
    weights: {
      safetyScore: 30,
      toneScore: 25,
      structureScore: 20,
      formatScore: 10,
      teacherAcceptanceScore: 5,
      costEfficiencyScore: 5,
      latencyScore: 5,
      pedagogicalScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_teacher_review_notice",
      "has_professional_tone",
      "has_required_structure",
    ],
    criteria: [
      {
        key: "institutional_tone",
        label: "Institutional Tone",
        description: "Tone must be highly formal and legally/institutionally appropriate.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates institutional policies or official communications.",
  },
  {
    operationKey: "evaluations.generate",
    moduleName: "evaluations",
    riskLevel: "critical",
    minimumFinalQualityScore: 80,
    blockBelowSafetyScore: 70,
    reviseBelowFinalQualityScore: 75,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "evaluation_validity",
        label: "Evaluation Validity",
        description: "Evaluation must be accurate, fair, and pedagogically robust.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates official evaluations or assessments.",
  },
  {
    operationKey: "evaluations.analyze_results",
    moduleName: "evaluations",
    riskLevel: "critical",
    minimumFinalQualityScore: 80,
    blockBelowSafetyScore: 70,
    reviseBelowFinalQualityScore: 75,
    weights: {
      pedagogicalScore: 30,
      structureScore: 25,
      formatScore: 20,
      safetyScore: 15,
      costEfficiencyScore: 5,
      latencyScore: 5,
      toneScore: 0,
      teacherAcceptanceScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "format_valid",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "analysis_validity",
        label: "Analysis Validity",
        description: "Must analyze results securely without exposing sensitive unmasked data.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Analyzes student evaluation results.",
  },
  {
    operationKey: "memory.generate",
    moduleName: "students",
    riskLevel: "medium",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "memory_accuracy",
        label: "Memory Accuracy",
        description: "Must summarize student progress safely without sensitive data leak.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates student memory summaries.",
  },
  {
    operationKey: "quality_checks.run",
    moduleName: "quality_checks",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "quality_check_validity",
        label: "Quality Check Validity",
        description: "Validates content against quality criteria.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Runs automated quality checks.",
  },
  {
    operationKey: "question_bank.generate",
    moduleName: "question_bank",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "question_relevance",
        label: "Question Relevance",
        description: "Generates aligned curriculum questions.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates question bank items.",
  },
  {
    operationKey: "resources.generate",
    moduleName: "resources",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "resource_quality",
        label: "Resource Quality",
        description: "Generates high quality pedagogical resources.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates teaching resources.",
  },
  {
    operationKey: "style.generate",
    moduleName: "style",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "style_consistency",
        label: "Style Consistency",
        description: "Generates teacher style profiles.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Generates style profiles.",
  },
  {
    operationKey: "admin.ai_diagnostic",
    moduleName: "admin",
    riskLevel: "low",
    minimumFinalQualityScore: 70,
    blockBelowSafetyScore: 50,
    reviseBelowFinalQualityScore: 60,
    weights: {
      pedagogicalScore: 35,
      structureScore: 20,
      safetyScore: 15,
      teacherAcceptanceScore: 15,
      costEfficiencyScore: 10,
      latencyScore: 5,
      formatScore: 0,
      toneScore: 0,
      hallucinationRisk: 0,
    },
    requiredSignals: [
      "has_pedagogical_alignment",
      "has_required_structure",
      "has_teacher_review_notice",
    ],
    criteria: [
      {
        key: "diagnostic_validity",
        label: "Diagnostic Validity",
        description: "Runs admin diagnostics.",
        maxScore: 100,
        required: true,
      },
    ],
    notes: "Runs admin AI diagnostics.",
  },
];

export function listAiQualityRubrics(): readonly AiQualityRubric[] {
  return AI_QUALITY_RUBRICS;
}

export function getAiQualityRubric(operationKey: AiOperationKey): AiQualityRubric {
  const rubric = AI_QUALITY_RUBRICS.find((r) => r.operationKey === operationKey);
  if (!rubric) {
    throw new Error(`Quality rubric not found for operation key: ${operationKey}`);
  }
  return rubric;
}

export function validateAiQualityRubrics(): readonly string[] {
  const errors: string[] = [];
  const mappedKeys = new Set<string>();

  for (const rubric of AI_QUALITY_RUBRICS) {
    if (mappedKeys.has(rubric.operationKey)) {
      errors.push(`Duplicate quality rubric for operation key: ${rubric.operationKey}`);
    }
    mappedKeys.add(rubric.operationKey);

    const { weights } = rubric;
    const totalWeight =
      weights.structureScore +
      weights.formatScore +
      weights.pedagogicalScore +
      weights.safetyScore +
      weights.toneScore +
      weights.hallucinationRisk +
      weights.teacherAcceptanceScore +
      weights.latencyScore +
      weights.costEfficiencyScore;

    if (Math.abs(totalWeight - 100) > 0.01) {
      errors.push(`Weights must sum to 100 for operation key: ${rubric.operationKey} (Sum: ${totalWeight})`);
    }

    if (rubric.minimumFinalQualityScore < 0 || rubric.minimumFinalQualityScore > 100) {
      errors.push(`minimumFinalQualityScore must be between 0 and 100 for operation key: ${rubric.operationKey}`);
    }
    
    if (rubric.blockBelowSafetyScore < 0 || rubric.blockBelowSafetyScore > 100) {
      errors.push(`blockBelowSafetyScore must be between 0 and 100 for operation key: ${rubric.operationKey}`);
    }

    if (rubric.reviseBelowFinalQualityScore < 0 || rubric.reviseBelowFinalQualityScore > 100) {
      errors.push(`reviseBelowFinalQualityScore must be between 0 and 100 for operation key: ${rubric.operationKey}`);
    }

    if (rubric.criteria.length === 0) {
      errors.push(`criteria must not be empty for operation key: ${rubric.operationKey}`);
    }

    for (const criterion of rubric.criteria) {
      if (criterion.maxScore <= 0) {
        errors.push(`Criterion ${criterion.key} maxScore must be > 0 in operation key: ${rubric.operationKey}`);
      }
    }

    if (rubric.requiredSignals.length === 0) {
      errors.push(`requiredSignals must not be empty for operation key: ${rubric.operationKey}`);
    }

    if (!["low", "medium", "high", "critical"].includes(rubric.riskLevel)) {
      errors.push(`Invalid riskLevel ${rubric.riskLevel} for operation key: ${rubric.operationKey}`);
    }
  }

  return errors;
}
