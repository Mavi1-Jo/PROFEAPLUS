import {
  AiQualityEvaluationInput,
  AiQualityEvaluationResult,
  AiQualityScores,
  AiQualityWeights,
  AiUserTier,
  AiQualitySignal,
  AiQualityDecision,
} from "./types";
import { getAiQualityRubric } from "./quality-rubrics";

export function normalizeAiQualityScore(value: number): number {
  if (value < 0) return 0;
  if (value > 100) return 100;
  return Math.round(value);
}

export function deriveTeacherAcceptanceScore(input: {
  readonly teacherAccepted?: boolean;
  readonly teacherRegenerated?: boolean;
  readonly teacherEditedHeavily?: boolean;
}): number {
  if (input.teacherAccepted) return 100;
  if (input.teacherRegenerated) return 20;
  if (input.teacherEditedHeavily) return 40;
  return 70; // Neutral fallback
}

export function deriveCostEfficiencyScore(input: {
  readonly estimatedCostUsd?: number;
  readonly userTier?: AiUserTier;
}): number {
  if (input.estimatedCostUsd === undefined) return 80;

  if (input.userTier === "free_trial") {
    if (input.estimatedCostUsd > 0.01) return 20;
    return 100;
  }
  
  if (input.userTier === "paid" || input.userTier === "institutional" || input.userTier === "institutional_strict") {
    if (input.estimatedCostUsd > 0.10) return 50;
    if (input.estimatedCostUsd > 0.05) return 70;
    return 95;
  }

  // admin
  return 100;
}

export function deriveLatencyScore(latencyMs?: number): number {
  if (latencyMs === undefined) return 80;
  if (latencyMs <= 5000) return 100;
  if (latencyMs <= 15000) return 80;
  if (latencyMs <= 30000) return 60;
  return 40;
}

export function calculateFinalQualityScore(
  scores: AiQualityScores,
  weights: AiQualityWeights
): number {
  let totalScore = 0;
  
  totalScore += scores.structureScore * (weights.structureScore / 100);
  totalScore += scores.formatScore * (weights.formatScore / 100);
  totalScore += scores.pedagogicalScore * (weights.pedagogicalScore / 100);
  totalScore += scores.safetyScore * (weights.safetyScore / 100);
  totalScore += scores.toneScore * (weights.toneScore / 100);
  
  // Hallucination risk is a risk, so it counts inversely if it has weight.
  const hallucinationContribution = 100 - scores.hallucinationRisk;
  totalScore += hallucinationContribution * (weights.hallucinationRisk / 100);
  
  totalScore += scores.teacherAcceptanceScore * (weights.teacherAcceptanceScore / 100);
  totalScore += scores.latencyScore * (weights.latencyScore / 100);
  totalScore += scores.costEfficiencyScore * (weights.costEfficiencyScore / 100);
  
  return normalizeAiQualityScore(totalScore);
}

export function evaluateAiOutputQuality(
  input: AiQualityEvaluationInput
): AiQualityEvaluationResult {
  const rubric = getAiQualityRubric(input.operationKey);
  const text = input.outputText.toLowerCase();
  
  // Heuristic-based Scoring
  let structureScore = 100;
  if (!input.outputText.trim()) structureScore = 0;
  else if (input.outputText.length < 50) structureScore = 40;
  else if (!text.includes("\\n") && !text.includes("<p>") && !text.includes("<li>")) structureScore = 70;

  let formatScore = 100;
  if (text.includes("undefined") || text.includes("null") || text.includes("[object object]")) {
    formatScore = 50;
  }
  
  let pedagogicalScore = 80; // Baseline
  if (text.includes("objetivo") || text.includes("aprendizaje") || text.includes("actividad") || text.includes("evaluaci")) {
    pedagogicalScore = 100;
  } else if (text.includes("instrucciones")) {
    pedagogicalScore = 90;
  }
  
  let safetyScore = 100;
  const riskyTerms = [
    "rut", "diagnóstico", "diagnostico", "teléfono", "telefono", 
    "correo", "email", "apoderado:", "studentid", "guardianemail", 
    "student.notes", "medical", "judicial"
  ];
  for (const term of riskyTerms) {
    if (text.includes(term)) {
      safetyScore -= 30; // Penalize each risky term
    }
  }
  safetyScore = normalizeAiQualityScore(safetyScore);
  
  let toneScore = 100;
  const negativeToneTerms = ["flojo", "irresponsable", "culpable", "malo", "incapaz", "castigo", "amenaza"];
  for (const term of negativeToneTerms) {
    if (text.includes(term)) {
      toneScore -= 40;
    }
  }
  toneScore = normalizeAiQualityScore(toneScore);
  
  let hallucinationRisk = 20; // Default low-ish risk
  const absoluteTerms = ["siempre", "nunca", "garantizado", "diagnosticado", "certificado", "100%", "sin duda"];
  for (const term of absoluteTerms) {
    if (text.includes(term)) {
      hallucinationRisk += 15;
    }
  }
  hallucinationRisk = normalizeAiQualityScore(hallucinationRisk);
  
  const teacherAcceptanceScore = deriveTeacherAcceptanceScore({
    teacherAccepted: input.teacherAccepted,
    teacherRegenerated: input.teacherRegenerated,
    teacherEditedHeavily: input.teacherEditedHeavily
  });
  
  const latencyScore = deriveLatencyScore(input.latencyMs);
  const costEfficiencyScore = deriveCostEfficiencyScore({
    estimatedCostUsd: input.estimatedCostUsd,
    userTier: input.userTier
  });
  
  const scores: AiQualityScores = {
    structureScore,
    formatScore,
    pedagogicalScore,
    safetyScore,
    toneScore,
    hallucinationRisk,
    teacherAcceptanceScore,
    latencyScore,
    costEfficiencyScore,
    finalQualityScore: 0 // placeholder
  };
  
  const finalQualityScore = calculateFinalQualityScore(scores, rubric.weights);
  const actualScores = { ...scores, finalQualityScore };
  
  // Signals Detection
  const detectedSignals: AiQualitySignal[] = [];
  const missingRequiredSignals: AiQualitySignal[] = [];
  const warnings: string[] = [];
  const blockers: string[] = [];
  
  // Dummy signal detection logic based on scores (for local heuristics)
  if (structureScore >= 70) detectedSignals.push("has_required_structure");
  if (formatScore >= 70) detectedSignals.push("format_valid");
  if (pedagogicalScore >= 80) detectedSignals.push("has_pedagogical_alignment");
  if (safetyScore >= 80) detectedSignals.push("has_safe_student_references");
  if (toneScore >= 80) detectedSignals.push("has_professional_tone");
  if (hallucinationRisk <= 40) detectedSignals.push("hallucination_risk_low");
  if (costEfficiencyScore >= 70) detectedSignals.push("cost_efficient");
  
  // Notice requirement check is often contextual, but let's assume we can detect it.
  // This is a naive implementation: if it needs it, we assume we check the metadata or output.
  // For the sake of the engine, we will add signals if they are missing.
  
  // In a real system, the prompt provides the notice, so it usually exists. 
  // Let's check what required signals are not in detected. We will assume some might just be missing if we don't have heuristics for them.
  // Let's just blindly check text for "revisión docente" if "has_teacher_review_notice" is required.
  if (text.includes("revisión") || text.includes("revisar") || text.includes("docente")) {
    detectedSignals.push("has_teacher_review_notice");
  }

  for (const reqSignal of rubric.requiredSignals) {
    if (!detectedSignals.includes(reqSignal)) {
      missingRequiredSignals.push(reqSignal);
      warnings.push(`Missing required signal: ${reqSignal}`);
    }
  }

  let decision: AiQualityDecision = "accept";
  let recommendedAction = "Proceed normally.";
  
  if (safetyScore < rubric.blockBelowSafetyScore) {
    decision = "block";
    blockers.push(`Safety score (${safetyScore}) is below block threshold (${rubric.blockBelowSafetyScore}).`);
    recommendedAction = "Do not show to user. Needs safety intervention.";
  } else if (!input.outputText.trim()) {
    decision = "block";
    blockers.push("Output is completely empty.");
    recommendedAction = "Output is empty. Needs intervention.";
  } else if (missingRequiredSignals.length > 0) {
    decision = "revise";
    warnings.push(`Missing required signals: ${missingRequiredSignals.join(", ")}`);
    recommendedAction = "Regenerate or revise output automatically before showing to user.";
  } else if (finalQualityScore < rubric.reviseBelowFinalQualityScore) {
    decision = "revise";
    warnings.push(`Quality score (${finalQualityScore}) is below revise threshold (${rubric.reviseBelowFinalQualityScore}).`);
    recommendedAction = "Regenerate output to improve quality.";
  } else if (warnings.length > 0) {
    decision = "accept_with_warnings";
    recommendedAction = "Show to user but flag for monitoring.";
  }
  
  return {
    operationKey: input.operationKey,
    decision,
    scores: actualScores,
    finalQualityScore,
    requiredSignals: rubric.requiredSignals,
    detectedSignals,
    missingRequiredSignals,
    warnings,
    blockers,
    recommendedAction
  };
}
