import type { StudentAliasRecord } from "@/lib/student-privacy/student-alias";

export type AiSafetyLevel = "green" | "yellow" | "red";

export type AiSafeStudentReference = {
  safeAlias: string;
  courseLabel: string;
};

export type AiSafePedagogicalContext = {
  subject?: string;
  gradeLevel?: string;
  observedLearningNeed?: string;
  pedagogicalGoal?: string;
  supportType?: string;
  activityType?: string;
  timeFrame?: string;
};

export type AiSafePayload = {
  student?: AiSafeStudentReference;
  group?: {
    courseLabel?: string;
    gradeLevel?: string;
  };
  pedagogicalContext: AiSafePedagogicalContext;
  safetyLevel: Exclude<AiSafetyLevel, "red">;
  safetyInstructions: string[];
  teacherReviewRequired: true;
};

export type BuildAiSafePayloadInput = {
  studentAlias?: StudentAliasRecord | null;
  courseLabel?: string | null;
  gradeLevel?: string | null;
  subject?: string | null;
  observedLearningNeed?: string | null;
  pedagogicalGoal?: string | null;
  supportType?: string | null;
  activityType?: string | null;
  timeFrame?: string | null;
  safetyLevel?: AiSafetyLevel;
  extraSafetyInstructions?: string[];
};

export const DEFAULT_AI_SAFETY_INSTRUCTIONS = [
  "Usar la información solo para generar apoyo pedagógico.",
  "No emitir diagnósticos clínicos, psicológicos ni psicopedagógicos.",
  "No tomar decisiones finales sobre calificaciones, promoción, repitencia, sanciones o derivaciones.",
  "No crear rankings de riesgo, conducta o potencial de estudiantes.",
  "Usar lenguaje respetuoso, observable, pedagógico y no estigmatizante.",
  "Entregar sugerencias para revisión y adaptación docente.",
] as const;

export function sanitizePedagogicalText(value?: string | null): string | undefined {
  if (!value) return undefined;
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length === 0) return undefined;
  return clean.substring(0, 2000);
}

export function buildAiSafePayload(input: BuildAiSafePayloadInput): AiSafePayload {
  if (input.safetyLevel === "red") {
    throw new Error("AI Generation blocked: safetyLevel 'red' is not permitted for payload generation.");
  }

  const finalSafetyLevel = input.safetyLevel || "green";

  const pedagogicalContext: AiSafePedagogicalContext = {};
  if (input.subject) pedagogicalContext.subject = sanitizePedagogicalText(input.subject);
  if (input.gradeLevel) pedagogicalContext.gradeLevel = sanitizePedagogicalText(input.gradeLevel);
  if (input.observedLearningNeed) pedagogicalContext.observedLearningNeed = sanitizePedagogicalText(input.observedLearningNeed);
  if (input.pedagogicalGoal) pedagogicalContext.pedagogicalGoal = sanitizePedagogicalText(input.pedagogicalGoal);
  if (input.supportType) pedagogicalContext.supportType = sanitizePedagogicalText(input.supportType);
  if (input.activityType) pedagogicalContext.activityType = sanitizePedagogicalText(input.activityType);
  if (input.timeFrame) pedagogicalContext.timeFrame = sanitizePedagogicalText(input.timeFrame);

  const instructionsSet = new Set<string>(DEFAULT_AI_SAFETY_INSTRUCTIONS);
  if (input.extraSafetyInstructions) {
    for (const inst of input.extraSafetyInstructions) {
      const sanitized = sanitizePedagogicalText(inst);
      if (sanitized) instructionsSet.add(sanitized);
    }
  }

  const payload: AiSafePayload = {
    pedagogicalContext,
    safetyLevel: finalSafetyLevel as Exclude<AiSafetyLevel, "red">,
    safetyInstructions: Array.from(instructionsSet),
    teacherReviewRequired: true
  };

  if (input.studentAlias) {
    payload.student = {
      safeAlias: input.studentAlias.safeAlias,
      courseLabel: input.studentAlias.courseLabel
    };
  } else if (input.courseLabel || input.gradeLevel) {
    payload.group = {};
    if (input.courseLabel) payload.group.courseLabel = sanitizePedagogicalText(input.courseLabel);
    if (input.gradeLevel) payload.group.gradeLevel = sanitizePedagogicalText(input.gradeLevel);
  }

  return payload;
}

export function serializeAiSafePayloadForPrompt(payload: AiSafePayload): string {
  const parts: string[] = ["Contexto seguro para IA:"];
  
  if (payload.student) {
    parts.push(`- Estudiante: ${payload.student.safeAlias}`);
    parts.push(`- Curso: ${payload.student.courseLabel}`);
  } else if (payload.group) {
    if (payload.group.courseLabel) parts.push(`- Curso: ${payload.group.courseLabel}`);
    if (payload.group.gradeLevel) parts.push(`- Nivel: ${payload.group.gradeLevel}`);
  }

  if (payload.pedagogicalContext.subject) parts.push(`- Asignatura: ${payload.pedagogicalContext.subject}`);
  if (payload.pedagogicalContext.observedLearningNeed) parts.push(`- Necesidad pedagógica observable: ${payload.pedagogicalContext.observedLearningNeed}`);
  if (payload.pedagogicalContext.pedagogicalGoal) parts.push(`- Objetivo pedagógico: ${payload.pedagogicalContext.pedagogicalGoal}`);
  if (payload.pedagogicalContext.supportType) parts.push(`- Tipo de apoyo: ${payload.pedagogicalContext.supportType}`);
  if (payload.pedagogicalContext.activityType) parts.push(`- Tipo de actividad: ${payload.pedagogicalContext.activityType}`);
  if (payload.pedagogicalContext.timeFrame) parts.push(`- Marco temporal: ${payload.pedagogicalContext.timeFrame}`);

  parts.push("");
  parts.push("Instrucciones de seguridad:");
  for (const inst of payload.safetyInstructions) {
    parts.push(`- ${inst}`);
  }

  if (payload.teacherReviewRequired) {
    parts.push("");
    parts.push("Nota: Este resultado será revisado y adaptado por el docente.");
  }

  return parts.join("\n");
}

export function assertAiSafePayloadHasNoTeacherOnlyFields(payload: unknown): void {
  const forbiddenKeys = new Set([
    "studentId",
    "displayName",
    "teacherDisplayName",
    "name",
    "nombre",
    "rut",
    "email",
    "phone",
    "telefono",
    "teléfono",
    "guardian",
    "apoderado",
    "parent",
    "diagnosis",
    "diagnóstico",
    "health",
    "salud",
    "privateNotes",
    "courseId",
    "userId",
    "institutionId"
  ]);

  function checkKeys(obj: unknown) {
    if (typeof obj !== "object" || obj === null) return;
    
    if (Array.isArray(obj)) {
      for (const item of obj) checkKeys(item);
      return;
    }

    for (const key of Object.keys(obj)) {
      if (forbiddenKeys.has(key)) {
         throw new Error(`SECURITY LEAK PREVENTED: Payload contains forbidden teacher-only field: ${key}`);
      }
      checkKeys((obj as Record<string, unknown>)[key]);
    }
  }

  checkKeys(payload);
}
