"use server";

import { testPrepExportAudience } from "@/lib/test-prep/export-audience";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { assertResourceWithinLimit } from "@/lib/entitlement-service";
import { buildTestPrepDocxBuffer } from "@/lib/test-prep-docx";
import { buildTestPrepPdfBuffer } from "@/lib/test-prep-pdf";
import { sanitizeFilename } from "@/lib/export/document-export";
import crypto from "crypto";
import { buildEvaluationAiSafeContext } from "@/lib/ai-safety/evaluation-safe-context";
import { prepareFreeTextPayloadForAi } from "@/lib/ai-safety/data-safety-check";

import { GEMINI_FLASH_MODEL } from "@/lib/ai/models";
async function getRunAiOperation() {
  const { runAiOperation } = await import("@/lib/ai-orchestration");
  return runAiOperation;
}
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────

const TEST_PREP_QUESTION_TYPES = [
  "alternatives",
  "true_false",
  "matching",
  "fill_blank",
  "short_answer",
  "long_answer",
  "problem_solving",
  "calculation",
  "reading_comprehension",
  "case_analysis",
  "mixed",
] as const;

const TEST_PREP_CREDIT_MODES = ["ahorro", "standard", "completo"] as const;
const TEST_PREP_DIFFICULTIES = ["easy", "mixed", "hard"] as const;
const TEST_PREP_SOURCE_TYPES = [
  "manual",
  "monthly_plan",
  "reinforcement",
  "evaluation",
] as const;

const LIMITS = {
  titleMin: 3,
  titleMax: 160,
  subjectMin: 2,
  subjectMax: 120,
  levelMax: 80,
  contentsTextMax: 6000,
  objectiveTextMax: 2000,
  skillsTextMax: 2000,
  instructionsTextMax: 3000,
  studyTipsTextMax: 3000,
  totalQuestionsMax: 80,
  totalPointsMax: 200,
  sourceWeekIdsMax: 6,
} as const;

const ERROR_MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: "Debes iniciar sesión para realizar esta acción.",
  DOCUMENT_NOT_FOUND: "El documento no fue encontrado o no tienes acceso.",
  COURSE_NOT_FOUND: "El curso seleccionado no fue encontrado o no te pertenece.",
  MONTHLY_PLAN_NOT_FOUND:
    "La planificación mensual seleccionada no fue encontrada o no te pertenece.",
  MONTHLY_PLAN_WEEK_NOT_FOUND:
    "Una o más semanas seleccionadas no pertenecen a la planificación indicada.",
  INVALID_INPUT: "Uno o más campos tienen un valor inválido.",
  INVALID_CREDIT_MODE: "El modo de generación seleccionado no es válido.",
  INVALID_SOURCE_TYPE: "El tipo de fuente seleccionado no es válido.",
  SOURCE_TYPE_NOT_IMPLEMENTED: "Este tipo de fuente no está disponible todavía.",
  DOCUMENT_ARCHIVED: "El documento está archivado y no puede modificarse.",
  DOCUMENT_PUBLISHED_CANNOT_EDIT:
    "Un documento publicado no puede editarse directamente. Archívalo primero.",
  DOCUMENT_PUBLISHED_CANNOT_DELETE:
    "Un documento publicado no puede eliminarse directamente. Archívalo primero.",
  DOCUMENT_HAS_READY_EXPORTS:
    "El documento tiene archivos listos. Archívalo antes de eliminarlo para evitar archivos huérfanos.",
  GEMINI_QUOTA_EXCEEDED:
    "El servicio de IA alcanzó un límite temporal de uso. Intenta nuevamente más tarde.",
  GEMINI_UNAVAILABLE:
    "El servicio de IA no está disponible temporalmente. Intenta nuevamente en unos minutos.",
  GEMINI_MODEL_NOT_FOUND:
    "El modelo de IA configurado no está disponible. Contacta soporte.",
  GEMINI_QUOTA_OR_RATE_LIMIT:
    "El servicio de IA alcanzó un límite temporal de uso. Intenta nuevamente más tarde.",
  TEST_PREP_BLUEPRINT_GENERATION_FAILED:
    "No pudimos generar una estructura válida. Intenta nuevamente.",
  TEST_PREP_BLUEPRINT_SAVE_FAILED:
    "No pudimos guardar la estructura generada. Intenta nuevamente.",
  NO_BLUEPRINT_FOR_GENERATION:
    "Primero genera o guarda una estructura del material antes de generar preguntas.",
  QUESTIONS_ALREADY_EXIST:
    "Este documento ya tiene preguntas generadas. Para regenerar, usa la opción de reemplazo.",
  TEST_PREP_QUESTIONS_GENERATION_FAILED:
    "No pudimos generar las preguntas. Intenta nuevamente.",
  TEST_PREP_QUESTIONS_SAVE_FAILED:
    "No pudimos guardar las preguntas generadas. Intenta nuevamente.",
  QUESTION_NOT_FOUND:
    "La pregunta no fue encontrada o no tienes acceso.",
  REINFORCEMENT_NOT_FOUND:
    "La sugerencia de reforzamiento seleccionada no fue encontrada o no te pertenece.",
  EVALUATION_NOT_FOUND:
    "La evaluación seleccionada no fue encontrada o no te pertenece.",
  QUESTION_BANK_ITEM_NOT_FOUND:
    "La pregunta del banco seleccionada no fue encontrada o no te pertenece.",
  UNKNOWN_ERROR: "Ocurrió un error inesperado. Intenta nuevamente.",
};

// ─── TYPES ────────────────────────────────────────────────────────────────────

export type TestPrepQuestionType = (typeof TEST_PREP_QUESTION_TYPES)[number];
export type TestPrepCreditMode = (typeof TEST_PREP_CREDIT_MODES)[number];
export type TestPrepDifficulty = (typeof TEST_PREP_DIFFICULTIES)[number];
export type TestPrepSourceType = (typeof TEST_PREP_SOURCE_TYPES)[number];
export type TestPrepDocumentStatus =
  | "draft"
  | "blueprint_ready"
  | "generated"
  | "reviewed"
  | "published"
  | "archived";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export type TestPrepDocument = {
  id: string;
  user_id: string;
  title: string;
  subject: string;
  level: string | null;
  course_id: string | null;
  source_type: TestPrepSourceType;
  source_plan_id: string | null;
  source_week_ids: string[];
  source_reinforcement_id: string | null;
  source_evaluation_id: string | null;
  contents_text: string | null;
  objective_text: string | null;
  skills_text: string | null;
  instructions_text: string | null;
  study_tips_text: string | null;
  credit_mode: TestPrepCreditMode;
  question_types: string[];
  difficulty: TestPrepDifficulty;
  include_answers: boolean;
  total_questions: number | null;
  total_points: number | null;
  blueprint_json: Record<string, unknown> | null;
  status: TestPrepDocumentStatus;
  created_at: string;
  updated_at: string;
};

export type TestPrepDocumentSummary = Pick<
  TestPrepDocument,
  | "id"
  | "user_id"
  | "title"
  | "subject"
  | "level"
  | "course_id"
  | "source_type"
  | "status"
  | "credit_mode"
  | "difficulty"
  | "total_questions"
  | "include_answers"
  | "created_at"
  | "updated_at"
>;

export type TestPrepQuestion = {
  id: string;
  document_id: string;
  user_id: string;
  order_index: number;
  question_number: number;
  section_label: string | null;
  question_text: string;
  question_type: TestPrepQuestionType;
  options: unknown;
  correct_answer: string | null;
  explanation: string | null;
  calculation_steps: string | null;
  difficulty: "easy" | "medium" | "hard";
  topic: string | null;
  skill: string | null;
  points: number;
  created_at: string;
  updated_at: string;
};

export type TestPrepExportSummary = {
  id: string;
  format: "docx" | "pdf";
  status: string;
  file_size_bytes: number | null;
  created_at: string;
  expires_at: string | null;
  /** PROFEA-676: a quién corresponde el archivo; sin dato en archivos antiguos. */
  audience?: "teacher" | "student" | null;
};

export type TestPrepShareLinkSummary = {
  id: string;
  document_id: string;
  export_id: string | null;
  label: string | null;
  allowed_formats: string[];
  expires_at: string | null;
  revoked_at: string | null;
  download_count: number;
  created_at: string;
  last_accessed_at: string | null;
  share_status: "active" | "expired" | "revoked";
};

export type TestPrepDocumentDetail = TestPrepDocument & {
  questions: TestPrepQuestion[];
  exports: TestPrepExportSummary[];
  shareLinks: TestPrepShareLinkSummary[];
};

export type TestPrepCreationContext = {
  courses: Array<{
    id: string;
    name: string;
    level: string | null;
  }>;
  monthlyPlans: Array<{
    id: string;
    subject: string;
    level: string | null;
    course_id: string | null;
    month_year: string;
    status: string;
  }>;
  monthlyPlanWeeks: Array<{
    id: string;
    plan_id: string;
    week_number: number;
    week_label: string | null;
    status: string;
    proposed_objectives: string | null;
    proposed_content: string | null;
    proposed_activities: string | null;
  }>;
  evaluations?: Array<{
    id: string;
    title: string;
    subject: string | null;
    course_id: string | null;
    assessment_type: string | null;
  }>;
  reinforcements?: Array<{
    id: string;
    title: string;
    summary: string;
    subject: string | null;
    level: string | null;
    course_id: string | null;
    learning_objective: string | null;
  }>;
};

export type CreateTestPrepDocumentInput = {
  title: string;
  subject: string;
  level?: string | null;
  course_id?: string | null;
  source_type?: TestPrepSourceType;
  source_plan_id?: string | null;
  source_week_ids?: string[];
  source_reinforcement_id?: string | null;
  source_evaluation_id?: string | null;
  contents_text?: string | null;
  objective_text?: string | null;
  skills_text?: string | null;
  instructions_text?: string | null;
  study_tips_text?: string | null;
  credit_mode?: TestPrepCreditMode;
  question_types?: string[];
  difficulty?: TestPrepDifficulty;
  include_answers?: boolean;
  total_questions?: number | null;
  total_points?: number | null;
};

export type TestPrepBlueprintSection = {
  section_id: string;
  order_index: number;
  title: string;
  question_type: TestPrepQuestionType;
  topic: string;
  skill: string;
  question_count: number;
  points_per_question: number;
  difficulty: "easy" | "medium" | "hard";
  instructions: string;
  answer_expectation: string;
  requires_calculation_steps: boolean;
};

export type TestPrepBlueprint = {
  version: 1;
  generated_at: string;
  source_summary: {
    source_type: "manual" | "monthly_plan" | "reinforcement" | "evaluation";
    subject: string;
    level: string | null;
    course_name?: string | null;
    used_monthly_plan?: boolean;
    selected_weeks_count?: number;
    source_quality_notes?: string[];
  };
  material_goal: string;
  estimated_total_questions: number;
  estimated_total_points: number | null;
  difficulty: "easy" | "mixed" | "hard";
  include_answers: boolean;
  recommended_duration_minutes?: number | null;
  sections: TestPrepBlueprintSection[];
  answer_key_plan: {
    include_answer_key: boolean;
    explanation_level: "brief" | "clear" | "detailed";
    include_calculation_steps: boolean;
    include_study_tips: boolean;
  };
  study_recommendations: string[];
  teacher_review_checklist: string[];
  quality_notes: string[];
};

type GeneratedTestPrepQuestion = {
  order_index: number;
  question_number: number;
  section_label: string | null;
  question_text: string;
  question_type: TestPrepQuestionType;
  options: unknown | null;
  correct_answer: string;
  explanation: string;
  calculation_steps: string | null;
  difficulty: "easy" | "medium" | "hard";
  topic: string | null;
  skill: string | null;
  points: number;
};

type GeneratedTestPrepQuestionsPayload = {
  version: 1;
  document_title: string;
  subject: string;
  level: string | null;
  total_questions: number;
  total_points: number;
  student_instructions: string;
  answer_key_title: string;
  questions: GeneratedTestPrepQuestion[];
};

export type UpdateTestPrepDocumentInput = {
  title?: string;
  subject?: string;
  level?: string | null;
  course_id?: string | null;
  source_type?: TestPrepSourceType;
  source_plan_id?: string | null;
  source_week_ids?: string[];
  source_reinforcement_id?: string | null;
  source_evaluation_id?: string | null;
  contents_text?: string | null;
  objective_text?: string | null;
  skills_text?: string | null;
  instructions_text?: string | null;
  study_tips_text?: string | null;
  credit_mode?: TestPrepCreditMode;
  question_types?: string[];
  difficulty?: TestPrepDifficulty;
  include_answers?: boolean;
  total_questions?: number | null;
  total_points?: number | null;
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────

type Db = Awaited<ReturnType<typeof createClient>>;

function validateRequiredText(field: string, value: unknown, min: number, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`INVALID_INPUT:${field}`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw new Error(`INVALID_INPUT:${field}`);
  return trimmed;
}

function validateOptionalText(
  field: string,
  value: unknown,
  maxLength: number
): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw new Error(`INVALID_INPUT:${field}`);
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (trimmed.length > maxLength) throw new Error(`INVALID_INPUT:${field}`);
  return trimmed;
}

function isValidQuestionType(value: string): value is TestPrepQuestionType {
  return (TEST_PREP_QUESTION_TYPES as readonly string[]).includes(value);
}

function normalizeQuestionTypes(values: unknown): TestPrepQuestionType[] {
  if (!Array.isArray(values)) return [];
  return [
    ...new Set(
      values
        .filter((v): v is string => typeof v === "string")
        .filter(isValidQuestionType)
    ),
  ];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeUuidArray(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [
    ...new Set(
      values
        .filter((v): v is string => typeof v === "string")
        .filter((v) => UUID_REGEX.test(v))
    ),
  ];
}

async function assertCourseOwnership(
  supabase: Db,
  userId: string,
  courseId: string
): Promise<void> {
  const { data } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("COURSE_NOT_FOUND");
}

async function assertMonthlyPlanOwnership(
  supabase: Db,
  userId: string,
  planId: string
): Promise<void> {
  const { data } = await supabase
    .from("monthly_plans")
    .select("id")
    .eq("id", planId)
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("MONTHLY_PLAN_NOT_FOUND");
}

async function assertMonthlyWeeksOwnership(
  supabase: Db,
  userId: string,
  planId: string,
  weekIds: string[]
): Promise<void> {
  if (weekIds.length === 0) return;
  const { data } = await supabase
    .from("monthly_plan_weeks")
    .select("id")
    .in("id", weekIds)
    .eq("plan_id", planId)
    .eq("user_id", userId);
  const found = (data ?? []).length;
  if (found !== weekIds.length) throw new Error("MONTHLY_PLAN_WEEK_NOT_FOUND");
}

export async function assertEvaluationOwnership(
  supabase: Db,
  userId: string,
  evaluationId: string
): Promise<{
  id: string;
  course_id: string | null;
  title: string;
  subject: string | null;
  assessment_type: string | null;
  oa_codes: unknown;
  metadata: unknown;
}> {
  const { data } = await supabase
    .from("evaluations")
    .select("id, course_id, title, subject, assessment_type, oa_codes, metadata")
    .eq("id", evaluationId)
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("EVALUATION_NOT_FOUND");
  return data;
}

async function getEvaluationContextForBlueprint(
  supabase: Db,
  userId: string,
  evaluationId: string
): Promise<{
  evalTitle: string;
  evalSubject: string | null;
  assessmentType: string | null;
  oaCodes: string[];
}> {
  const evaluation = await assertEvaluationOwnership(supabase, userId, evaluationId);
  const oaCodes: string[] = [];
  if (Array.isArray(evaluation.oa_codes)) {
    for (const code of evaluation.oa_codes) {
      if (typeof code === "string") {
        oaCodes.push(code.slice(0, 100));
      } else if (
        typeof code === "object" &&
        code !== null &&
        "code" in code &&
        typeof (code as Record<string, unknown>).code === "string"
      ) {
        oaCodes.push(String((code as Record<string, unknown>).code).slice(0, 100));
      }
    }
  }
  return {
    evalTitle: evaluation.title,
    evalSubject: evaluation.subject,
    assessmentType: evaluation.assessment_type,
    oaCodes: oaCodes.slice(0, 20),
  };
}

export async function assertReinforcementOwnership(
  supabase: Db,
  userId: string,
  reinforcementId: string
): Promise<{
  id: string;
  course_id: string | null;
  title: string;
  summary: string;
  subject: string | null;
  level: string | null;
  learning_objective: string | null;
  teacher_notes: string | null;
  ai_narrative: string | null;
}> {
  const { data } = await supabase
    .from("reinforcement_suggestions")
    .select("id, course_id, title, summary, subject, level, learning_objective, teacher_notes, ai_narrative")
    .eq("id", reinforcementId)
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("REINFORCEMENT_NOT_FOUND");
  return data;
}

async function getReinforcementContextForBlueprint(
  supabase: Db,
  userId: string,
  reinforcementId: string
): Promise<{
  reinfTitle: string;
  reinfSummary: string;
  reinfSubject: string | null;
  reinfLevel: string | null;
  learningObjective: string | null;
  teacherNotes: string | null;
}> {
  const reinf = await assertReinforcementOwnership(supabase, userId, reinforcementId);
  return {
    reinfTitle: reinf.title,
    reinfSummary: reinf.summary,
    reinfSubject: reinf.subject,
    reinfLevel: reinf.level,
    learningObjective: reinf.learning_objective,
    teacherNotes: reinf.teacher_notes,
  };
}

function resolveErrorCode(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (msg.startsWith("INVALID_INPUT:")) return "INVALID_INPUT";
    if (msg in ERROR_MESSAGES) return msg;
  }
  return "UNKNOWN_ERROR";
}

function safeError(err: unknown): ActionResult<never> {
  const code = resolveErrorCode(err);
  return { ok: false, error: ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN_ERROR, code };
}

// ─── BLUEPRINT HELPERS ────────────────────────────────────────────────────────

function compactText(value: string | null | undefined, max: number): string {
  if (!value) return "";
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max) + "…";
}

function extractJsonObjectFromAiText(text: string): unknown {
  // Strip all markdown code fences (```json ... ``` or ``` ... ```)
  const stripped = text
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/gi, "")
    .trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
  const candidate = stripped.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
}

function normalizeBlueprintSection(value: unknown, index: number): TestPrepBlueprintSection {
  if (!value || typeof value !== "object") throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  const s = value as Record<string, unknown>;
  const qt =
    typeof s.question_type === "string" &&
    (TEST_PREP_QUESTION_TYPES as readonly string[]).includes(s.question_type)
      ? (s.question_type as TestPrepQuestionType)
      : "alternatives";
  const diff =
    typeof s.difficulty === "string" && ["easy", "medium", "hard"].includes(s.difficulty)
      ? (s.difficulty as "easy" | "medium" | "hard")
      : "medium";
  return {
    section_id:
      typeof s.section_id === "string" ? s.section_id : `section_${index + 1}`,
    order_index: typeof s.order_index === "number" ? s.order_index : index,
    title:
      typeof s.title === "string" ? s.title.slice(0, 200) : `Sección ${index + 1}`,
    question_type: qt,
    topic: typeof s.topic === "string" ? s.topic.slice(0, 500) : "",
    skill: typeof s.skill === "string" ? s.skill.slice(0, 500) : "",
    question_count:
      typeof s.question_count === "number" && s.question_count > 0
        ? Math.min(Math.round(s.question_count), 40)
        : 5,
    points_per_question:
      typeof s.points_per_question === "number" && s.points_per_question >= 0
        ? s.points_per_question
        : 1,
    difficulty: diff,
    instructions:
      typeof s.instructions === "string" ? s.instructions.slice(0, 1000) : "",
    answer_expectation:
      typeof s.answer_expectation === "string"
        ? s.answer_expectation.slice(0, 1000)
        : "",
    requires_calculation_steps:
      typeof s.requires_calculation_steps === "boolean"
        ? s.requires_calculation_steps
        : false,
  };
}

function validateTestPrepBlueprint(value: unknown): TestPrepBlueprint {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
  const v = value as Record<string, unknown>;

  // Accept version 1 as number or string "1"
  const version = v.version === 1 || v.version === "1" ? 1 : v.version;
  if (version !== 1) throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");

  if (typeof v.material_goal !== "string" || !v.material_goal.trim()) {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
  // estimated_total_questions: accept numeric string as fallback
  const totalQ =
    typeof v.estimated_total_questions === "number"
      ? v.estimated_total_questions
      : typeof v.estimated_total_questions === "string"
      ? parseInt(v.estimated_total_questions as string, 10)
      : 0;
  if (!Number.isFinite(totalQ) || totalQ < 1) {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
  if (!Array.isArray(v.sections) || v.sections.length === 0) {
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }

  const rawSrc = (v.source_summary ?? {}) as Record<string, unknown>;
  const rawAkp = (v.answer_key_plan ?? {}) as Record<string, unknown>;
  const diffVal =
    typeof v.difficulty === "string" && ["easy", "mixed", "hard"].includes(v.difficulty)
      ? (v.difficulty as "easy" | "mixed" | "hard")
      : "mixed";
  const explLevel =
    typeof rawAkp.explanation_level === "string" &&
    ["brief", "clear", "detailed"].includes(rawAkp.explanation_level as string)
      ? (rawAkp.explanation_level as "brief" | "clear" | "detailed")
      : "clear";

  return {
    version: 1,
    generated_at:
      typeof v.generated_at === "string" ? v.generated_at : new Date().toISOString(),
    source_summary: {
      source_type:
        typeof rawSrc.source_type === "string"
          ? (rawSrc.source_type as TestPrepBlueprint["source_summary"]["source_type"])
          : "manual",
      subject: typeof rawSrc.subject === "string" ? rawSrc.subject : "",
      level:
        typeof rawSrc.level === "string" ? rawSrc.level : null,
      course_name:
        typeof rawSrc.course_name === "string" ? rawSrc.course_name : null,
      used_monthly_plan:
        typeof rawSrc.used_monthly_plan === "boolean"
          ? rawSrc.used_monthly_plan
          : false,
      selected_weeks_count:
        typeof rawSrc.selected_weeks_count === "number"
          ? rawSrc.selected_weeks_count
          : undefined,
      source_quality_notes: Array.isArray(rawSrc.source_quality_notes)
        ? (rawSrc.source_quality_notes as unknown[])
            .filter((x) => typeof x === "string")
            .slice(0, 5) as string[]
        : [],
    },
    material_goal: (v.material_goal as string).slice(0, 2000),
    estimated_total_questions: Math.min(Math.round(totalQ), 80),
    estimated_total_points:
      typeof v.estimated_total_points === "number" ? v.estimated_total_points : null,
    difficulty: diffVal,
    include_answers:
      typeof v.include_answers === "boolean" ? v.include_answers : false,
    recommended_duration_minutes:
      typeof v.recommended_duration_minutes === "number"
        ? v.recommended_duration_minutes
        : null,
    sections: (v.sections as unknown[]).slice(0, 12).map((s, i) =>
      normalizeBlueprintSection(s, i)
    ),
    answer_key_plan: {
      include_answer_key:
        typeof rawAkp.include_answer_key === "boolean"
          ? rawAkp.include_answer_key
          : false,
      explanation_level: explLevel,
      include_calculation_steps:
        typeof rawAkp.include_calculation_steps === "boolean"
          ? rawAkp.include_calculation_steps
          : false,
      include_study_tips:
        typeof rawAkp.include_study_tips === "boolean"
          ? rawAkp.include_study_tips
          : false,
    },
    study_recommendations: Array.isArray(v.study_recommendations)
      ? (v.study_recommendations as unknown[])
          .filter((x) => typeof x === "string")
          .slice(0, 8) as string[]
      : [],
    teacher_review_checklist: Array.isArray(v.teacher_review_checklist)
      ? (v.teacher_review_checklist as unknown[])
          .filter((x) => typeof x === "string")
          .slice(0, 10) as string[]
      : [],
    quality_notes: Array.isArray(v.quality_notes)
      ? (v.quality_notes as unknown[])
          .filter((x) => typeof x === "string")
          .slice(0, 6) as string[]
      : [],
  };
}

function getBlueprintQuestionRangeByMode(mode: TestPrepCreditMode): {
  min: number;
  max: number;
  typesMin: number;
  typesMax: number;
  detail: string;
} {
  if (mode === "ahorro")
    return { min: 10, max: 12, typesMin: 2, typesMax: 3, detail: "breve" };
  if (mode === "completo")
    return { min: 30, max: 40, typesMin: 4, typesMax: 7, detail: "detallado" };
  return { min: 18, max: 25, typesMin: 3, typesMax: 5, detail: "claro" };
}

function getExplanationLevelByMode(mode: TestPrepCreditMode): "brief" | "clear" | "detailed" {
  if (mode === "ahorro") return "brief";
  if (mode === "completo") return "detailed";
  return "clear";
}

type MonthlyWeekContext = {
  week_number: number;
  week_label: string | null;
  status: string;
  proposed_objectives: string | null;
  proposed_content: string | null;
  proposed_activities: string | null;
};

async function getMonthlyPlanContextForBlueprint(
  supabase: Db,
  userId: string,
  planId: string,
  weekIds: string[]
): Promise<{
  planSubject: string;
  planLevel: string | null;
  weeks: MonthlyWeekContext[];
  qualityNotes: string[];
}> {
  const { data: plan } = await supabase
    .from("monthly_plans")
    .select("subject, level")
    .eq("id", planId)
    .eq("user_id", userId)
    .single();

  const { data: weeks } = await supabase
    .from("monthly_plan_weeks")
    .select(
      "week_number, week_label, status, proposed_objectives, proposed_content, proposed_activities"
    )
    .in("id", weekIds)
    .eq("plan_id", planId)
    .eq("user_id", userId)
    .order("week_number", { ascending: true });

  const qualityNotes: string[] = [];
  const safeWeeks = (weeks ?? []) as MonthlyWeekContext[];

  for (const w of safeWeeks) {
    if (!w.proposed_content && !w.proposed_objectives) {
      qualityNotes.push(
        `La semana ${w.week_number} no tiene contenidos registrados. La IA usará datos del documento para inferir su alcance.`
      );
    }
    if (w.status === "proposed") {
      qualityNotes.push(
        `La semana ${w.week_number} aún podría requerir validación docente antes de usarla como base definitiva.`
      );
    }
  }

  return {
    planSubject: plan?.subject ?? "",
    planLevel: plan?.level ?? null,
    weeks: safeWeeks,
    qualityNotes,
  };
}

function buildTestPrepBlueprintPrompt(args: {
  doc: {
    title: string;
    subject: string;
    level: string | null;
    source_type: string;
    question_types: string[];
    difficulty: string;
    include_answers: boolean;
    total_questions: number | null;
    total_points: number | null;
    contents_text: string | null;
    objective_text: string | null;
    skills_text: string | null;
    instructions_text: string | null;
    study_tips_text: string | null;
  };
  courseName: string | null;
  monthlyContext: { planSubject: string; planLevel: string | null; weeks: MonthlyWeekContext[]; qualityNotes: string[] } | null;
  evalContext?: { evalTitle: string; evalSubject: string | null; assessmentType: string | null; oaCodes: string[] } | null;
  reinfContext?: { reinfTitle: string; reinfSummary: string; reinfSubject: string | null; reinfLevel: string | null; learningObjective: string | null; teacherNotes: string | null } | null;
  creditMode: TestPrepCreditMode;
}): string {
  const { doc, courseName, monthlyContext, evalContext, reinfContext, creditMode } = args;
  const range = getBlueprintQuestionRangeByMode(creditMode);
  const explLevel = getExplanationLevelByMode(creditMode);

  const qtList = doc.question_types.length
    ? doc.question_types.join(", ")
    : "alternativas";

  const questionHint = doc.total_questions
    ? `El docente indicó ${doc.total_questions} preguntas. Úsalo como referencia.`
    : `Sugiere entre ${range.min} y ${range.max} preguntas en total.`;

  const pointsHint = doc.total_points
    ? `Puntaje total deseado: ${doc.total_points} puntos.`
    : "Asigna puntajes coherentes a cada sección (1–4 pts por pregunta).";

  let weeksBlock = "";
  if (monthlyContext && monthlyContext.weeks.length > 0) {
    const parts = monthlyContext.weeks
      .map(
        (w) =>
          `Semana ${w.week_number}${w.week_label ? ` (${w.week_label})` : ""}:\n` +
          (w.proposed_objectives ? `  - Objetivos propuestos: ${w.proposed_objectives}\n` : "") +
          (w.proposed_content ? `  - Contenidos propuestos: ${w.proposed_content}\n` : "") +
          (w.proposed_activities ? `  - Actividades propuestas: ${w.proposed_activities}\n` : "")
      )
      .join("\n");
    weeksBlock = `\nCONTEXTO DE PLANIFICACIÓN MENSUAL (${monthlyContext.planSubject}${monthlyContext.planLevel ? ` - ${monthlyContext.planLevel}` : ""}):\n${parts}`;
  }

  let evalBlock = "";
  if (evalContext) {
    evalBlock =
      `\nCONTEXTO DE EVALUACIÓN BASE:\n` +
      `- Título: ${evalContext.evalTitle}\n` +
      (evalContext.evalSubject ? `- Asignatura: ${evalContext.evalSubject}\n` : "") +
      (evalContext.assessmentType ? `- Tipo: ${evalContext.assessmentType}\n` : "") +
      (evalContext.oaCodes.length ? `- Objetivos de Aprendizaje: ${evalContext.oaCodes.join(", ")}\n` : "");
  }

  let reinfBlock = "";
  if (reinfContext) {
    reinfBlock =
      `\nCONTEXTO DE REFORZAMIENTO:\n` +
      `- Foco de sugerencia: ${reinfContext.reinfTitle}\n` +
      `- Resumen pedagógico: ${reinfContext.reinfSummary}\n` +
      (reinfContext.learningObjective ? `- Objetivo a reforzar: ${reinfContext.learningObjective}\n` : "") +
      (reinfContext.teacherNotes ? `- Notas del docente: ${reinfContext.teacherNotes}\n` : "");
  }

  const qualityWarning =
    monthlyContext?.qualityNotes.length
      ? `\nADVERTENCIAS DE CALIDAD DE FUENTE:\n${monthlyContext.qualityNotes.map((n) => `- ${n}`).join("\n")}`
      : "";

  const modeDesc =
    creditMode === "ahorro"
      ? "Genera un blueprint breve y conciso. Usa 2–3 tipos de preguntas y pocas secciones."
      : creditMode === "completo"
      ? "Genera un blueprint robusto y detallado. Usa 4–7 tipos de preguntas con mayor cobertura pedagógica, checklist docente detallado y recomendaciones de estudio."
      : "Genera un blueprint balanceado. Usa 3–5 tipos de preguntas con buena distribución de habilidades.";

  const jsonSchema = `{
  "version": 1,
  "generated_at": "<ISO string>",
  "source_summary": {
    "source_type": "${doc.source_type}",
    "subject": "<string>",
    "level": "<string|null>",
    "course_name": "<string|null>",
    "used_monthly_plan": <boolean>,
    "selected_weeks_count": <number|null>,
    "source_quality_notes": ["<string>", ...]
  },
  "material_goal": "<descripción del objetivo del material en 1-2 oraciones>",
  "estimated_total_questions": <number ${range.min}–${range.max}>,
  "estimated_total_points": <number|null>,
  "difficulty": "${doc.difficulty}",
  "include_answers": ${doc.include_answers},
  "recommended_duration_minutes": <number|null>,
  "sections": [
    {
      "section_id": "s1",
      "order_index": 0,
      "title": "<título de la sección>",
      "question_type": "<uno de: ${qtList}>",
      "topic": "<tema específico que cubre esta sección>",
      "skill": "<habilidad cognitiva que se evalúa>",
      "question_count": <number>,
      "points_per_question": <number>,
      "difficulty": "<easy|medium|hard>",
      "instructions": "<instrucción breve para el estudiante>",
      "answer_expectation": "<qué se espera de la respuesta del estudiante>",
      "requires_calculation_steps": <boolean>
    }
  ],
  "answer_key_plan": {
    "include_answer_key": ${doc.include_answers},
    "explanation_level": "${explLevel}",
    "include_calculation_steps": <boolean>,
    "include_study_tips": <boolean>
  },
  "study_recommendations": ["<consejo de estudio>", ...],
  "teacher_review_checklist": ["<ítem a revisar>", ...],
  "quality_notes": ["<observación de calidad>", ...]
}`;

  return `IMPORTANTE: Tu respuesta debe ser ÚNICAMENTE el objeto JSON, sin ningún texto adicional, sin explicaciones, sin markdown, sin bloques de código, sin \`\`\`json, sin \`\`\`. Solo el JSON puro comenzando con { y terminando con }. Si agregas cualquier texto fuera del JSON, la respuesta será rechazada.

Eres un asistente pedagógico para docentes de colegios. Tu tarea es generar SOLO el blueprint (estructura) de un material de preparación de prueba. NO generes las preguntas finales. NO generes respuestas completas. NO inventes ni incluyas datos de estudiantes. NO diagnostiques estudiantes.

El campo "version" DEBE ser el número entero 1 (no string, no null).

Responde SOLO JSON válido. Sin markdown. Sin bloque \`\`\`json. Sin texto antes ni después del JSON.

DATOS DEL MATERIAL:
- Título: ${doc.title}
- Asignatura: ${doc.subject}${doc.level ? ` — Nivel: ${doc.level}` : ""}${courseName ? ` — Curso: ${courseName}` : ""}
- Fuente: ${doc.source_type === "monthly_plan" ? "Planificación mensual" : doc.source_type === "evaluation" ? "Evaluación existente" : doc.source_type === "reinforcement" ? "Sugerencia de reforzamiento" : "Contenidos manuales"}
- Tipos de preguntas seleccionados: ${qtList}
- Dificultad: ${doc.difficulty}
- Incluir respuestas al final: ${doc.include_answers ? "Sí" : "No"}
${questionHint}
${pointsHint}

${doc.contents_text ? `CONTENIDOS A EVALUAR:\n${compactText(doc.contents_text, 3000)}` : ""}
${doc.objective_text ? `\nOBJETIVO DE APRENDIZAJE:\n${compactText(doc.objective_text, 800)}` : ""}
${doc.skills_text ? `\nHABILIDADES:\n${compactText(doc.skills_text, 800)}` : ""}
${doc.instructions_text ? `\nINSTRUCCIONES BASE:\n${compactText(doc.instructions_text, 800)}` : ""}
${weeksBlock}
${evalBlock}
${reinfBlock}
${qualityWarning}

MODO DE GENERACIÓN: ${creditMode.toUpperCase()} — ${modeDesc}

REGLAS PEDAGÓGICAS OBLIGATORIAS:
- Solo usa los tipos de preguntas seleccionados por el docente. Si la lista incluye "mixed", puedes combinar tipos a criterio pedagógico.
- Distribuye las preguntas entre secciones temáticas coherentes.
- Diversifica habilidades cognitivas (recordar, comprender, aplicar, analizar).
- Si el contenido es insuficiente, agrega advertencias en quality_notes y sugiere una estructura razonable.
- Los cálculos paso a paso solo si la asignatura/contenido lo requiere (matemáticas, ciencias, etc.).
- enfoque escolar: lenguaje claro, directo, adecuado para docentes.
- NO diagnostiques estudiantes, NO incluyas nombres, NO uses datos privados.

ESTRUCTURA JSON ESPERADA:
${jsonSchema}`;
}


// ─── QUESTIONS HELPERS ────────────────────────────────────────────────────────

function buildTestPrepQuestionsPrompt(args: {
  doc: {
    title: string;
    subject: string;
    level: string | null;
    difficulty: string;
    include_answers: boolean;
    contents_text: string | null;
    objective_text: string | null;
    skills_text: string | null;
    instructions_text: string | null;
    study_tips_text: string | null;
  };
  blueprint: TestPrepBlueprint;
  creditMode: TestPrepCreditMode;
  monthlyContext: { weeks: MonthlyWeekContext[] } | null;
  oaCodes?: string[];
  reinfContext?: { reinfTitle: string; reinfSummary: string; reinfSubject: string | null; reinfLevel: string | null; learningObjective: string | null; teacherNotes: string | null } | null;
}): string {
  const { doc, blueprint, creditMode, monthlyContext, oaCodes, reinfContext } = args;
  // La cantidad y el puntaje los fija la estructura que el docente aprobó; el modo solo cambia el detalle.
  const questionCount = blueprint.sections.reduce((sum, s) => sum + s.question_count, 0);
  const pointsTotal = blueprint.sections.reduce((sum, s) => sum + s.question_count * s.points_per_question, 0);
  const explLevel = getExplanationLevelByMode(creditMode);

  const sectionsBlock = blueprint.sections
    .map(
      (s, i) =>
        `Sección ${i + 1}: "${s.title}" — ${s.question_count} pregunta${s.question_count !== 1 ? "s" : ""}, ` +
        `tipo: ${s.question_type}, tema: "${s.topic}", habilidad: "${s.skill}", ` +
        `dificultad: ${s.difficulty}, ${s.points_per_question} pt${s.points_per_question !== 1 ? "s" : ""}/pregunta.` +
        (s.instructions ? ` Instrucción: "${s.instructions.slice(0, 200)}"` : "") +
        (s.requires_calculation_steps ? " Requiere pasos de cálculo." : "")
    )
    .join("\n");

  const countHint =
    `Genera exactamente ${questionCount} preguntas en total (${pointsTotal} puntos), ` +
    `con la cantidad y el puntaje por pregunta de cada sección del blueprint. No agregues preguntas extra.` +
    (creditMode === "completo" ? " Mayor detalle y variedad en cada una." : "");

  const explanationHint =
    explLevel === "brief"
      ? "Las explicaciones deben ser breves (1–2 oraciones)."
      : explLevel === "detailed"
      ? "Las explicaciones deben ser detalladas con fundamentos y ejemplos cuando corresponda."
      : "Las explicaciones deben ser claras y suficientes para que el estudiante entienda.";

  let weeksBlock = "";
  if (monthlyContext && monthlyContext.weeks.length > 0) {
    const parts = monthlyContext.weeks
      .slice(0, 4)
      .map(
        (w) =>
          `Semana ${w.week_number}: ${compactText(w.proposed_objectives, 200) || ""} / ${compactText(w.proposed_content, 200) || ""}`
      )
      .join("\n");
    weeksBlock = `\nCONTEXTO SEMANAS:\n${parts}`;
  }

  let reinfBlock = "";
  if (reinfContext) {
    reinfBlock =
      `\nCONTEXTO DE REFORZAMIENTO:\n` +
      `- Foco de sugerencia: ${reinfContext.reinfTitle}\n` +
      `- Resumen pedagógico: ${reinfContext.reinfSummary}\n` +
      (reinfContext.learningObjective ? `- Objetivo a reforzar: ${reinfContext.learningObjective}\n` : "") +
      (reinfContext.teacherNotes ? `- Notas del docente: ${reinfContext.teacherNotes}\n` : "");
  }

  return `IMPORTANTE: Responde SOLO JSON válido. Sin markdown. Sin bloque \`\`\`json. Sin texto antes ni después del JSON.

Eres un asistente pedagógico para docentes. Genera las preguntas FINALES de un material de evaluación siguiendo la estructura aprobada (blueprint).

DATOS DEL MATERIAL:
- Título: ${doc.title}
- Asignatura: ${doc.subject}${doc.level ? ` — Nivel: ${doc.level}` : ""}
- Objetivo: ${compactText(doc.objective_text, 400) || "(no especificado)"}${oaCodes?.length ? `\n- Objetivos de Aprendizaje: ${oaCodes.join(", ")}` : ""}
- Dificultad: ${doc.difficulty}
- Incluir clave de respuestas: ${doc.include_answers ? "Sí" : "No"}
${doc.contents_text ? `\nCONTENIDOS:\n${compactText(doc.contents_text, 1800)}` : ""}
${doc.skills_text ? `\nHABILIDADES:\n${compactText(doc.skills_text, 400)}` : ""}
${doc.instructions_text ? `\nINSTRUCCIONES:\n${compactText(doc.instructions_text, 400)}` : ""}
${weeksBlock}
${reinfBlock}

BLUEPRINT APROBADO:
Objetivo del material: ${blueprint.material_goal}
${sectionsBlock}

MODO ${creditMode.toUpperCase()}: ${countHint}
${explanationHint}

REGLAS OBLIGATORIAS:
- Sigue el orden de secciones del blueprint. Usa section_label = título exacto de la sección.
- Para "alternatives": 4 opciones label A/B/C/D en el campo options.
- Para "true_false": 2 opciones label V/F.
- Para otros tipos: options = null.
- correct_answer siempre obligatorio y explícito (indica la letra si es alternativa).
- explanation siempre obligatorio.
- calculation_steps obligatorio cuando question_type es "calculation" o "problem_solving" o la sección requiere pasos. En otros casos: null.
- question_number inicia en 1, order_index en 0.
- Usa español profesional neutro. Sin datos de estudiantes reales.

ESTRUCTURA JSON ESPERADA:
{
  "version": 1,
  "document_title": "${doc.title.replace(/"/g, '\\"')}",
  "subject": "${doc.subject.replace(/"/g, '\\"')}",
  "level": ${doc.level ? `"${doc.level}"` : "null"},
  "total_questions": <número>,
  "total_points": <número>,
  "student_instructions": "<instrucción general para el estudiante>",
  "answer_key_title": "Clave de respuestas",
  "questions": [
    {
      "order_index": 0,
      "question_number": 1,
      "section_label": "<título de la sección>",
      "question_text": "<texto>",
      "question_type": "<tipo>",
      "options": [{"label": "A", "text": "..."},...] o null,
      "correct_answer": "<respuesta>",
      "explanation": "<explicación>",
      "calculation_steps": "<pasos>" o null,
      "difficulty": "<easy|medium|hard>",
      "topic": "<tema>",
      "skill": "<habilidad>",
      "points": <número>
    }
  ]
}

Responde SOLO JSON válido. Sin markdown. Sin texto adicional.`;
}

function normalizeGeneratedQuestion(value: unknown, index: number): GeneratedTestPrepQuestion {
  if (!value || typeof value !== "object") {
    throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
  }
  const q = value as Record<string, unknown>;

  const qt =
    typeof q.question_type === "string" &&
    (TEST_PREP_QUESTION_TYPES as readonly string[]).includes(q.question_type)
      ? (q.question_type as TestPrepQuestionType)
      : "short_answer";

  const diff =
    typeof q.difficulty === "string" && ["easy", "medium", "hard"].includes(q.difficulty)
      ? (q.difficulty as "easy" | "medium" | "hard")
      : "medium";

  const questionText = typeof q.question_text === "string" ? q.question_text.trim() : "";
  if (!questionText) throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");

  const correctAnswer = typeof q.correct_answer === "string" ? q.correct_answer.trim() : "";
  if (!correctAnswer) throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");

  const explanation = typeof q.explanation === "string" ? q.explanation.trim() : "";

  return {
    order_index: typeof q.order_index === "number" ? q.order_index : index,
    question_number: typeof q.question_number === "number" ? q.question_number : index + 1,
    section_label: typeof q.section_label === "string" ? q.section_label.slice(0, 200) : null,
    question_text: questionText.slice(0, 3000),
    question_type: qt,
    options: q.options ?? null,
    correct_answer: correctAnswer.slice(0, 2000),
    explanation: explanation.slice(0, 3000),
    calculation_steps:
      typeof q.calculation_steps === "string" ? q.calculation_steps.slice(0, 3000) : null,
    difficulty: diff,
    topic: typeof q.topic === "string" ? q.topic.slice(0, 500) : null,
    skill: typeof q.skill === "string" ? q.skill.slice(0, 500) : null,
    points:
      typeof q.points === "number" && q.points >= 0 ? Math.min(Math.round(q.points * 10) / 10, 20) : 1,
  };
}

function validateGeneratedQuestionsPayload(value: unknown): GeneratedTestPrepQuestionsPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
  }
  const v = value as Record<string, unknown>;

  const version = v.version === 1 || v.version === "1" ? 1 : v.version;
  if (version !== 1) throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");

  if (!Array.isArray(v.questions) || v.questions.length === 0) {
    throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
  }

  const questions = (v.questions as unknown[])
    .slice(0, 60)
    .map((q, i) => normalizeGeneratedQuestion(q, i));

  const totalQ =
    typeof v.total_questions === "number"
      ? v.total_questions
      : typeof v.total_questions === "string"
      ? parseInt(v.total_questions as string, 10)
      : questions.length;

  const totalPts =
    typeof v.total_points === "number"
      ? v.total_points
      : typeof v.total_points === "string"
      ? parseFloat(v.total_points as string)
      : questions.reduce((s, q) => s + q.points, 0);

  return {
    version: 1,
    document_title: typeof v.document_title === "string" ? v.document_title : "",
    subject: typeof v.subject === "string" ? v.subject : "",
    level: typeof v.level === "string" ? v.level : null,
    total_questions: Number.isFinite(totalQ) ? Math.max(1, Math.min(totalQ, 60)) : questions.length,
    total_points: Number.isFinite(totalPts) ? totalPts : questions.reduce((s, q) => s + q.points, 0),
    student_instructions:
      typeof v.student_instructions === "string" ? v.student_instructions.slice(0, 1000) : "",
    answer_key_title:
      typeof v.answer_key_title === "string"
        ? v.answer_key_title.slice(0, 200)
        : "Clave de respuestas",
    questions,
  };
}

// ─── GEMINI HELPER ────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const blueprintSchema: any = {
  type: "OBJECT",
  properties: {
    version: { type: "NUMBER" },
    generated_at: { type: "STRING" },
    source_summary: {
      type: "OBJECT",
      properties: {
        source_type: { type: "STRING" },
        subject: { type: "STRING" },
        level: { type: "STRING" },
        course_name: { type: "STRING" },
        used_monthly_plan: { type: "BOOLEAN" },
        selected_weeks_count: { type: "NUMBER" },
        source_quality_notes: { type: "ARRAY", items: { type: "STRING" } },
      },
    },
    material_goal: { type: "STRING" },
    estimated_total_questions: { type: "NUMBER" },
    estimated_total_points: { type: "NUMBER" },
    difficulty: { type: "STRING" },
    include_answers: { type: "BOOLEAN" },
    recommended_duration_minutes: { type: "NUMBER" },
    sections: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          section_id: { type: "STRING" },
          order_index: { type: "NUMBER" },
          title: { type: "STRING" },
          question_type: { type: "STRING" },
          topic: { type: "STRING" },
          skill: { type: "STRING" },
          question_count: { type: "NUMBER" },
          points_per_question: { type: "NUMBER" },
          difficulty: { type: "STRING" },
          instructions: { type: "STRING" },
          answer_expectation: { type: "STRING" },
          requires_calculation_steps: { type: "BOOLEAN" },
        },
        required: [
          "section_id",
          "order_index",
          "title",
          "question_type",
          "topic",
          "skill",
          "question_count",
          "points_per_question",
          "difficulty",
          "instructions",
          "answer_expectation",
          "requires_calculation_steps",
        ],
      },
    },
    answer_key_plan: {
      type: "OBJECT",
      properties: {
        include_answer_key: { type: "BOOLEAN" },
        explanation_level: { type: "STRING" },
        include_calculation_steps: { type: "BOOLEAN" },
        include_study_tips: { type: "BOOLEAN" },
      },
      required: [
        "include_answer_key",
        "explanation_level",
        "include_calculation_steps",
        "include_study_tips",
      ],
    },
    study_recommendations: { type: "ARRAY", items: { type: "STRING" } },
    teacher_review_checklist: { type: "ARRAY", items: { type: "STRING" } },
    quality_notes: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: [
    "version",
    "generated_at",
    "source_summary",
    "material_goal",
    "estimated_total_questions",
    "difficulty",
    "include_answers",
    "sections",
    "answer_key_plan",
    "study_recommendations",
    "teacher_review_checklist",
    "quality_notes",
  ],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const questionsSchema: any = {
  type: "OBJECT",
  properties: {
    version: { type: "NUMBER" },
    document_title: { type: "STRING" },
    subject: { type: "STRING" },
    level: { type: "STRING" },
    total_questions: { type: "NUMBER" },
    total_points: { type: "NUMBER" },
    student_instructions: { type: "STRING" },
    answer_key_title: { type: "STRING" },
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          order_index: { type: "NUMBER" },
          question_number: { type: "NUMBER" },
          section_label: { type: "STRING" },
          question_text: { type: "STRING" },
          question_type: { type: "STRING" },
          options: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                label: { type: "STRING" },
                text: { type: "STRING" },
              },
              required: ["label", "text"],
            },
          },
          correct_answer: { type: "STRING" },
          explanation: { type: "STRING" },
          calculation_steps: { type: "STRING" },
          difficulty: { type: "STRING" },
          topic: { type: "STRING" },
          skill: { type: "STRING" },
          points: { type: "NUMBER" },
        },
        required: [
          "order_index",
          "question_number",
          "question_text",
          "question_type",
          "correct_answer",
          "explanation",
          "difficulty",
          "points",
        ],
      },
    },
  },
  required: [
    "version",
    "document_title",
    "subject",
    "total_questions",
    "total_points",
    "student_instructions",
    "answer_key_title",
    "questions",
  ],
};

async function runTestPrepBlueprintAiWithVerifiedSafety(args: {
  model: string;
  prompt: string;
  documentId: string;
  creditMode: TestPrepCreditMode;
  safetyMetadata: {
    safeContextApplied: boolean;
    dataSafetyCheckApplied: boolean;
    teacherReviewRequired: boolean;
  };
  usageCtx: import("@/lib/profea-usage").AiUsageExecutionContext;
  /** Usuario autenticado: el control de pais de la ruta de IA lo necesita (sin el, se rechaza como pais UNKNOWN). */
  userId?: string | null;
}): Promise<string> {
  try {
    const runAiOperation = await getRunAiOperation();
    const aiResult = await runAiOperation({
      operationKey: "test_prep.suggest_blueprint",
      usageContext: args.usageCtx,
      prompt: args.prompt,
      model: args.model,
      responseSchema: blueprintSchema,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "test_prep",
        teacherReviewRequired: true,
        summary: args.prompt,
      },
      metadata: {
        userId: args.userId ?? null,
        persistMetrics: false,
      },
    });

    const text = aiResult.text?.trim();
    if (text) return text;

    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  } catch (sdkErr) {
    const sdkErrMsg = sdkErr instanceof Error ? sdkErr.message : String(sdkErr);
    const isQuotaError = /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(sdkErrMsg);
    const isUnavailable = /503|unavailable/i.test(sdkErrMsg);
    const isModelNotFound = /404|NOT_FOUND|model.*not.*found|invalid.*model/i.test(sdkErrMsg);

    console.error("[test-prep] TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED", {
      code: "TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED",
      modelFamily: args.model,
      errorName: sdkErr instanceof Error ? sdkErr.name : typeof sdkErr,
      isQuotaError,
      isUnavailable,
      isModelNotFound,
    });

    if (isQuotaError) throw new Error("GEMINI_QUOTA_EXCEEDED");
    if (isUnavailable) throw new Error("GEMINI_UNAVAILABLE");
    if (isModelNotFound) throw new Error("GEMINI_MODEL_NOT_FOUND");
    throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
  }
}

export async function generateGeminiTextForTestPrepBlueprint(args: {
  model: string;
  prompt: string;
  documentId: string;
  creditMode: TestPrepCreditMode;
  usageCtx: import("@/lib/profea-usage").AiUsageExecutionContext;
  /** Usuario autenticado: el control de pais de la ruta de IA lo necesita (sin el, se rechaza como pais UNKNOWN). */
  userId?: string | null;
}): Promise<string> {
  const safetyPrep = prepareFreeTextPayloadForAi({ prompt: args.prompt });
  if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
    console.error("[test-prep] TEST_PREP_AI_PROMPT_BLOCKED_BY_DATA_SAFETY", {
      code: "TEST_PREP_AI_PROMPT_BLOCKED_BY_DATA_SAFETY",
      blockedReason: safetyPrep.blockedReason ?? "unknown",
    });
    throw new Error(safetyPrep.teacherMessage ?? "Contenido no permitido por políticas de seguridad de datos.");
  }

  return runTestPrepBlueprintAiWithVerifiedSafety({
    model: args.model,
    prompt: safetyPrep.sanitizedFields.prompt,
    documentId: args.documentId,
    creditMode: args.creditMode,
    safetyMetadata: safetyPrep.safetyMetadata,
    usageCtx: args.usageCtx,
    userId: args.userId,
  });
}

export async function generateGeminiTextForTestPrepQuestions(args: {
  model: string;
  prompt: string;
  /** Instrucciones de seguridad propias de Profe A+, agregadas despues del filtro de datos. */
  trustedSafetySuffix?: string;
  documentId: string;
  creditMode: TestPrepCreditMode;
  usageCtx: import("@/lib/profea-usage").AiUsageExecutionContext;
  /** Usuario autenticado: el control de pais de la ruta de IA lo necesita (sin el, se rechaza como pais UNKNOWN). */
  userId?: string | null;
}): Promise<string> {
  const safetyPrep = prepareFreeTextPayloadForAi({ prompt: args.prompt });
  if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
    console.error("[test-prep] TEST_PREP_AI_PROMPT_BLOCKED_BY_DATA_SAFETY", {
      code: "TEST_PREP_AI_PROMPT_BLOCKED_BY_DATA_SAFETY",
      blockedReason: safetyPrep.blockedReason ?? "unknown",
    });
    throw new Error(safetyPrep.teacherMessage ?? "Contenido no permitido por políticas de seguridad de datos.");
  }

  try {
    const runAiOperation = await getRunAiOperation();
    const finalPrompt = args.trustedSafetySuffix
      ? `${safetyPrep.sanitizedFields.prompt}\n\n${args.trustedSafetySuffix}`
      : safetyPrep.sanitizedFields.prompt;
    const aiResult = await runAiOperation({
      operationKey: "test_prep.generate_document",
      usageContext: args.usageCtx,
      prompt: finalPrompt,
      model: args.model,
      responseSchema: questionsSchema,
      safeContext: {
        kind: "ai_safe_context",
        safetyVersion: "1.0",
        sourceModule: "test_prep",
        teacherReviewRequired: true,
        summary: finalPrompt,
      },
      metadata: {
        userId: args.userId ?? null,
        persistMetrics: false,
      },
    });

    const text = aiResult.text?.trim();
    if (text) return text;

    throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
  } catch (sdkErr) {
    const sdkErrMsg = sdkErr instanceof Error ? sdkErr.message : String(sdkErr);
    const safeErrorMessage = sdkErrMsg.slice(0, 240);
    const isQuotaError = /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(sdkErrMsg);
    const isUnavailable = /503|unavailable/i.test(sdkErrMsg);
    const isModelNotFound = /404|NOT_FOUND|model.*not.*found|invalid.*model/i.test(sdkErrMsg);

    console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_GEMINI_CALL_FAILED", {
      code: "TEST_PREP_GENERATE_QUESTIONS_GEMINI_CALL_FAILED",
      modelFamily: args.model,
      errorName: sdkErr instanceof Error ? sdkErr.name : typeof sdkErr,
      isQuotaError,
      isUnavailable,
      isModelNotFound,
    });

    if (isQuotaError) throw new Error("GEMINI_QUOTA_EXCEEDED");
    if (isUnavailable) throw new Error("GEMINI_UNAVAILABLE");
    if (isModelNotFound) throw new Error("GEMINI_MODEL_NOT_FOUND");
    throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
  }
}

// ─── SERVER ACTIONS ───────────────────────────────────────────────────────────

export async function getTestPrepCreationContext(): Promise<
  ActionResult<TestPrepCreationContext>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return safeError(new Error("AUTH_REQUIRED"));

  const [coursesRes, plansRes, weeksRes, evalsRes, reinfRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, name, level")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("monthly_plans")
      .select("id, subject, level, course_id, month_year, status")
      .eq("user_id", user.id)
      .not("status", "eq", "archived")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("monthly_plan_weeks")
      .select(
        "id, plan_id, week_number, week_label, status, proposed_objectives, proposed_content, proposed_activities"
      )
      .eq("user_id", user.id)
      .in("status", ["approved", "generated", "in_use", "completed"])
      .order("week_number", { ascending: true }),
    supabase
      .from("evaluations")
      .select("id, title, subject, course_id, assessment_type")
      .eq("user_id", user.id)
      .not("status", "eq", "archived")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("reinforcement_suggestions")
      .select("id, title, summary, subject, level, course_id, learning_objective")
      .eq("user_id", user.id)
      .not("status", "eq", "archived")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return {
    ok: true,
    data: {
      courses: (coursesRes.data ?? []) as TestPrepCreationContext["courses"],
      monthlyPlans: (plansRes.data ?? []) as TestPrepCreationContext["monthlyPlans"],
      monthlyPlanWeeks: (weeksRes.data ?? []) as TestPrepCreationContext["monthlyPlanWeeks"],
      evaluations: (evalsRes.data ?? []) as TestPrepCreationContext["evaluations"],
      reinforcements: (reinfRes.data ?? []) as TestPrepCreationContext["reinforcements"],
    },
  };
}

export async function getTestPrepDocuments(filters?: {
  includeArchived?: boolean;
}): Promise<ActionResult<TestPrepDocumentSummary[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return safeError(new Error("AUTH_REQUIRED"));

  let query = supabase
    .from("test_prep_documents")
    .select(
      "id, user_id, title, subject, level, course_id, source_type, status, credit_mode, difficulty, total_questions, include_answers, created_at, updated_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (!filters?.includeArchived) {
    query = query.not("status", "eq", "archived");
  }

  const { data, error } = await query;
  if (error) return safeError(new Error("UNKNOWN_ERROR"));
  return { ok: true, data: (data ?? []) as TestPrepDocumentSummary[] };
}

export async function getTestPrepDocument(
  documentId: string
): Promise<ActionResult<TestPrepDocumentDetail>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return safeError(new Error("AUTH_REQUIRED"));

  const { data: doc, error: docError } = await supabase
    .from("test_prep_documents")
    .select("*")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .single();

  if (docError || !doc) return safeError(new Error("DOCUMENT_NOT_FOUND"));

  const [questionsRes, exportsRes, shareLinksRes] = await Promise.all([
    supabase
      .from("test_prep_questions")
      .select("*")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("order_index", { ascending: true }),
    supabase
      .from("test_prep_exports")
      .select("id, format, status, file_size_bytes, created_at, expires_at, storage_path")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("test_prep_share_links")
      .select(
        "id, document_id, export_id, label, allowed_formats, expires_at, revoked_at, download_count, created_at, last_accessed_at"
      )
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const rawLinks = (shareLinksRes.data ?? []) as Array<{
    id: string;
    document_id: string;
    export_id: string | null;
    label: string | null;
    allowed_formats: string[];
    expires_at: string | null;
    revoked_at: string | null;
    download_count: number;
    created_at: string;
    last_accessed_at: string | null;
  }>;

  const now = new Date();
  const shareLinks: TestPrepShareLinkSummary[] = rawLinks.map((l) => ({
    ...l,
    share_status: l.revoked_at
      ? "revoked"
      : l.expires_at && new Date(l.expires_at) < now
        ? "expired"
        : "active",
  }));

  return {
    ok: true,
    data: {
      ...(doc as TestPrepDocument),
      questions: (questionsRes.data ?? []) as TestPrepQuestion[],
      // La ruta del archivo no sale al navegador: solo a quién corresponde.
      exports: (exportsRes.data ?? []).map(({ storage_path, ...exported }) => ({
        ...exported,
        audience: testPrepExportAudience(storage_path as string | null),
      })) as TestPrepExportSummary[],
      shareLinks,
    },
  };
}

export async function createTestPrepDocument(
  input: CreateTestPrepDocumentInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    await assertResourceWithinLimit(user.id, "test_preparations");

    const title = validateRequiredText(
      "title",
      input.title,
      LIMITS.titleMin,
      LIMITS.titleMax
    );
    const subject = validateRequiredText(
      "subject",
      input.subject,
      LIMITS.subjectMin,
      LIMITS.subjectMax
    );
    const level = validateOptionalText("level", input.level, LIMITS.levelMax);
    const contentsText = validateOptionalText(
      "contents_text",
      input.contents_text,
      LIMITS.contentsTextMax
    );
    const objectiveText = validateOptionalText(
      "objective_text",
      input.objective_text,
      LIMITS.objectiveTextMax
    );
    const skillsText = validateOptionalText(
      "skills_text",
      input.skills_text,
      LIMITS.skillsTextMax
    );
    const instructionsText = validateOptionalText(
      "instructions_text",
      input.instructions_text,
      LIMITS.instructionsTextMax
    );
    const studyTipsText = validateOptionalText(
      "study_tips_text",
      input.study_tips_text,
      LIMITS.studyTipsTextMax
    );

    const creditMode = input.credit_mode ?? "standard";
    if (!(TEST_PREP_CREDIT_MODES as readonly string[]).includes(creditMode))
      throw new Error("INVALID_CREDIT_MODE");

    const sourceType = input.source_type ?? "manual";
    if (!(TEST_PREP_SOURCE_TYPES as readonly string[]).includes(sourceType))
      throw new Error("INVALID_SOURCE_TYPE");

    const difficulty = input.difficulty ?? "mixed";
    if (!(TEST_PREP_DIFFICULTIES as readonly string[]).includes(difficulty))
      throw new Error("INVALID_INPUT:difficulty");

    const questionTypes = normalizeQuestionTypes(input.question_types ?? []);

    const totalQuestions = input.total_questions ?? null;
    if (
      totalQuestions !== null &&
      (totalQuestions < 0 || totalQuestions > LIMITS.totalQuestionsMax)
    )
      throw new Error("INVALID_INPUT:total_questions");

    const totalPoints = input.total_points ?? null;
    if (
      totalPoints !== null &&
      (totalPoints < 0 || totalPoints > LIMITS.totalPointsMax)
    )
      throw new Error("INVALID_INPUT:total_points");

    const includeAnswers = input.include_answers ?? true;

    const courseId =
      input.course_id === "" ? null : (input.course_id ?? null);
    if (courseId) await assertCourseOwnership(supabase, user.id, courseId);

    let sourcePlanId: string | null = null;
    let sourceWeekIds: string[] = [];
    let sourceReinforcementId: string | null = null;
    let sourceEvaluationId: string | null = null;

    if (sourceType === "monthly_plan") {
      const rawPlanId = input.source_plan_id ?? null;
      if (!rawPlanId) throw new Error("MONTHLY_PLAN_NOT_FOUND");
      await assertMonthlyPlanOwnership(supabase, user.id, rawPlanId);
      sourcePlanId = rawPlanId;

      const rawWeekIds = normalizeUuidArray(input.source_week_ids ?? []);
      if (rawWeekIds.length > LIMITS.sourceWeekIdsMax)
        throw new Error("INVALID_INPUT:source_week_ids");
      if (rawWeekIds.length > 0)
        await assertMonthlyWeeksOwnership(supabase, user.id, sourcePlanId, rawWeekIds);
      sourceWeekIds = rawWeekIds;
    } else if (sourceType === "reinforcement") {
      const rawReinfId = input.source_reinforcement_id ?? null;
      if (!rawReinfId) throw new Error("REINFORCEMENT_NOT_FOUND");
      const { data: reinf, error: rErr } = await supabase
        .from("reinforcement_suggestions")
        .select("id, user_id")
        .eq("id", rawReinfId)
        .eq("user_id", user.id)
        .single();
      if (rErr || !reinf) throw new Error("REINFORCEMENT_NOT_FOUND");
      sourceReinforcementId = rawReinfId;
    } else if (sourceType === "evaluation") {
      const rawEvalId = input.source_evaluation_id ?? null;
      if (!rawEvalId) throw new Error("EVALUATION_NOT_FOUND");
      await assertEvaluationOwnership(supabase, user.id, rawEvalId);
      sourceEvaluationId = rawEvalId;
    }

    const { data, error } = await supabase
      .from("test_prep_documents")
      .insert({
        user_id: user.id,
        title,
        subject,
        level,
        course_id: courseId,
        source_type: sourceType,
        source_plan_id: sourcePlanId,
        source_week_ids: sourceWeekIds,
        source_reinforcement_id: sourceReinforcementId,
        source_evaluation_id: sourceEvaluationId,
        contents_text: contentsText,
        objective_text: objectiveText,
        skills_text: skillsText,
        instructions_text: instructionsText,
        study_tips_text: studyTipsText,
        credit_mode: creditMode,
        question_types: questionTypes,
        difficulty,
        include_answers: includeAnswers,
        total_questions: totalQuestions,
        total_points: totalPoints,
        status: "draft",
        blueprint_json: null,
      })
      .select("id")
      .single();

    if (error || !data) throw new Error("UNKNOWN_ERROR");

    revalidatePath("/app/preparacion-pruebas");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    return safeError(err);
  }
}

export async function updateTestPrepDocument(
  documentId: string,
  input: UpdateTestPrepDocumentInput
): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: existing, error: fetchError } = await supabase
      .from("test_prep_documents")
      .select("id, status, source_type, source_plan_id, source_reinforcement_id, source_evaluation_id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) throw new Error("DOCUMENT_NOT_FOUND");
    if (existing.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (existing.status === "published")
      throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    const updates: Record<string, unknown> = {};

    if (input.title !== undefined)
      updates.title = validateRequiredText(
        "title",
        input.title,
        LIMITS.titleMin,
        LIMITS.titleMax
      );
    if (input.subject !== undefined)
      updates.subject = validateRequiredText(
        "subject",
        input.subject,
        LIMITS.subjectMin,
        LIMITS.subjectMax
      );
    if (input.level !== undefined)
      updates.level = validateOptionalText("level", input.level, LIMITS.levelMax);
    if (input.contents_text !== undefined)
      updates.contents_text = validateOptionalText(
        "contents_text",
        input.contents_text,
        LIMITS.contentsTextMax
      );
    if (input.objective_text !== undefined)
      updates.objective_text = validateOptionalText(
        "objective_text",
        input.objective_text,
        LIMITS.objectiveTextMax
      );
    if (input.skills_text !== undefined)
      updates.skills_text = validateOptionalText(
        "skills_text",
        input.skills_text,
        LIMITS.skillsTextMax
      );
    if (input.instructions_text !== undefined)
      updates.instructions_text = validateOptionalText(
        "instructions_text",
        input.instructions_text,
        LIMITS.instructionsTextMax
      );
    if (input.study_tips_text !== undefined)
      updates.study_tips_text = validateOptionalText(
        "study_tips_text",
        input.study_tips_text,
        LIMITS.studyTipsTextMax
      );
    if (input.credit_mode !== undefined) {
      if (!(TEST_PREP_CREDIT_MODES as readonly string[]).includes(input.credit_mode))
        throw new Error("INVALID_CREDIT_MODE");
      updates.credit_mode = input.credit_mode;
    }
    if (input.difficulty !== undefined) {
      if (!(TEST_PREP_DIFFICULTIES as readonly string[]).includes(input.difficulty))
        throw new Error("INVALID_INPUT:difficulty");
      updates.difficulty = input.difficulty;
    }
    if (input.question_types !== undefined)
      updates.question_types = normalizeQuestionTypes(input.question_types);
    if (input.include_answers !== undefined)
      updates.include_answers = input.include_answers;
    if (input.total_questions !== undefined) {
      const tq = input.total_questions;
      if (tq !== null && (tq < 0 || tq > LIMITS.totalQuestionsMax))
        throw new Error("INVALID_INPUT:total_questions");
      updates.total_questions = tq;
    }
    if (input.total_points !== undefined) {
      const tp = input.total_points;
      if (tp !== null && (tp < 0 || tp > LIMITS.totalPointsMax))
        throw new Error("INVALID_INPUT:total_points");
      updates.total_points = tp;
    }
    if (input.course_id !== undefined) {
      const courseId = input.course_id === "" ? null : input.course_id;
      if (courseId) await assertCourseOwnership(supabase, user.id, courseId);
      updates.course_id = courseId;
    }

    const effectiveSourceType =
      (input.source_type as string | undefined) ?? (existing.source_type as string);
    const isChangingSource =
      input.source_type !== undefined ||
      input.source_plan_id !== undefined ||
      input.source_week_ids !== undefined ||
      input.source_reinforcement_id !== undefined ||
      input.source_evaluation_id !== undefined;

    if (isChangingSource) {
      if (input.source_type !== undefined) {
        if (!(TEST_PREP_SOURCE_TYPES as readonly string[]).includes(input.source_type))
          throw new Error("INVALID_SOURCE_TYPE");
        updates.source_type = input.source_type;
      }

      if (effectiveSourceType === "manual") {
        updates.source_plan_id = null;
        updates.source_week_ids = [];
        updates.source_reinforcement_id = null;
        updates.source_evaluation_id = null;
      } else if (effectiveSourceType === "monthly_plan") {
        const planId =
          input.source_plan_id !== undefined
            ? input.source_plan_id
            : (existing.source_plan_id as string | null);
        if (!planId) throw new Error("MONTHLY_PLAN_NOT_FOUND");
        await assertMonthlyPlanOwnership(supabase, user.id, planId);
        updates.source_plan_id = planId;
        updates.source_reinforcement_id = null;
        updates.source_evaluation_id = null;

        if (input.source_week_ids !== undefined) {
          const weekIds = normalizeUuidArray(input.source_week_ids);
          if (weekIds.length > LIMITS.sourceWeekIdsMax)
            throw new Error("INVALID_INPUT:source_week_ids");
          if (weekIds.length > 0)
            await assertMonthlyWeeksOwnership(supabase, user.id, planId, weekIds);
          updates.source_week_ids = weekIds;
        }
      } else if (effectiveSourceType === "reinforcement") {
        const reinfId =
          input.source_reinforcement_id !== undefined
            ? input.source_reinforcement_id
            : (existing.source_reinforcement_id as string | null);
        if (!reinfId) throw new Error("REINFORCEMENT_NOT_FOUND");
        await assertReinforcementOwnership(supabase, user.id, reinfId);
        updates.source_reinforcement_id = reinfId;
        updates.source_plan_id = null;
        updates.source_week_ids = [];
        updates.source_evaluation_id = null;
      } else if (effectiveSourceType === "evaluation") {
        const evalId =
          input.source_evaluation_id !== undefined
            ? input.source_evaluation_id
            : (existing.source_evaluation_id as string | null);
        if (!evalId) throw new Error("EVALUATION_NOT_FOUND");
        await assertEvaluationOwnership(supabase, user.id, evalId);
        updates.source_evaluation_id = evalId;
        updates.source_plan_id = null;
        updates.source_week_ids = [];
        updates.source_reinforcement_id = null;
      }
    }

    if (Object.keys(updates).length === 0) return { ok: true, data: undefined };

    const { error } = await supabase
      .from("test_prep_documents")
      .update(updates)
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return safeError(err);
  }
}

export async function archiveTestPrepDocument(
  documentId: string
): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: existing, error: fetchError } = await supabase
      .from("test_prep_documents")
      .select("id, status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) throw new Error("DOCUMENT_NOT_FOUND");

    const { error } = await supabase
      .from("test_prep_documents")
      .update({ status: "archived" })
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return safeError(err);
  }
}

export async function deleteTestPrepDocument(
  documentId: string
): Promise<ActionResult<void>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: existing, error: fetchError } = await supabase
      .from("test_prep_documents")
      .select("id, status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) throw new Error("DOCUMENT_NOT_FOUND");
    if (existing.status === "published")
      throw new Error("DOCUMENT_PUBLISHED_CANNOT_DELETE");

    // Block delete if Storage files exist to avoid orphaned files
    const { data: readyExports } = await supabase
      .from("test_prep_exports")
      .select("id")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .eq("status", "ready")
      .limit(1);

    if (readyExports && readyExports.length > 0)
      throw new Error("DOCUMENT_HAS_READY_EXPORTS");

    const { error } = await supabase
      .from("test_prep_documents")
      .delete()
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath("/app/preparacion-pruebas");
    return { ok: true, data: undefined };
  } catch (err) {
    return safeError(err);
  }
}

export async function duplicateTestPrepDocument(
  documentId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: original, error: fetchError } = await supabase
      .from("test_prep_documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !original) throw new Error("DOCUMENT_NOT_FOUND");

    const newStatus: TestPrepDocumentStatus = original.blueprint_json
      ? "blueprint_ready"
      : "draft";

    const { data: newDoc, error: insertError } = await supabase
      .from("test_prep_documents")
      .insert({
        user_id: user.id,
        title: `Copia de ${original.title as string}`,
        subject: original.subject,
        level: original.level,
        course_id: original.course_id,
        source_type: original.source_type,
        source_plan_id: original.source_plan_id,
        source_week_ids: (original.source_week_ids as string[]) ?? [],
        source_reinforcement_id: original.source_reinforcement_id,
        source_evaluation_id: original.source_evaluation_id,
        contents_text: original.contents_text,
        objective_text: original.objective_text,
        skills_text: original.skills_text,
        instructions_text: original.instructions_text,
        study_tips_text: original.study_tips_text,
        credit_mode: original.credit_mode,
        question_types: (original.question_types as string[]) ?? [],
        difficulty: original.difficulty,
        include_answers: original.include_answers,
        total_questions: original.total_questions,
        total_points: original.total_points,
        blueprint_json: original.blueprint_json,
        status: newStatus,
      })
      .select("id")
      .single();

    if (insertError || !newDoc) throw new Error("UNKNOWN_ERROR");

    revalidatePath("/app/preparacion-pruebas");
    return { ok: true, data: { id: newDoc.id } };
  } catch (err) {
    return safeError(err);
  }
}

export async function suggestTestPrepBlueprint(
  documentId: string,
  input?: { creditMode?: TestPrepCreditMode; idempotencyKey?: string }
): Promise<ActionResult<{ documentId: string; blueprint: TestPrepBlueprint }>> {
  try {
    try {
      await requireCurrentLegalAcceptance();
    } catch (error) {
      if (isLegalAcceptanceRequiredError(error)) {
        return { ok: false, error: error.message, code: error.code };
      }
      throw error;
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select(
        "id, title, subject, level, course_id, source_type, source_plan_id, source_week_ids, source_evaluation_id, source_reinforcement_id, contents_text, objective_text, skills_text, instructions_text, study_tips_text, question_types, difficulty, include_answers, total_questions, total_points, credit_mode, status"
      )
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    const rawMode = input?.creditMode ?? (doc.credit_mode as TestPrepCreditMode) ?? "standard";
    const creditMode: TestPrepCreditMode =
      (TEST_PREP_CREDIT_MODES as readonly string[]).includes(rawMode)
        ? (rawMode as TestPrepCreditMode)
        : "standard";

    // Resolve course name
    let courseName: string | null = null;
    if (doc.course_id) {
      const { data: course } = await supabase
        .from("courses")
        .select("name")
        .eq("id", doc.course_id as string)
        .eq("user_id", user.id)
        .single();
      courseName = course?.name ?? null;
    }

    // Collect monthly plan context if applicable
    let monthlyContext: Awaited<ReturnType<typeof getMonthlyPlanContextForBlueprint>> | null = null;
    if (doc.source_type === "monthly_plan" && doc.source_plan_id && Array.isArray(doc.source_week_ids) && (doc.source_week_ids as string[]).length > 0) {
      monthlyContext = await getMonthlyPlanContextForBlueprint(
        supabase,
        user.id,
        doc.source_plan_id as string,
        doc.source_week_ids as string[]
      );
    }

    // Collect evaluation context if applicable
    let evalContext: Awaited<ReturnType<typeof getEvaluationContextForBlueprint>> | null = null;
    if (doc.source_type === "evaluation" && doc.source_evaluation_id) {
      evalContext = await getEvaluationContextForBlueprint(
        supabase,
        user.id,
        doc.source_evaluation_id as string
      );
    }

    // Collect reinforcement context if applicable
    let reinfContext: Awaited<ReturnType<typeof getReinforcementContextForBlueprint>> | null = null;
    if (doc.source_type === "reinforcement" && doc.source_reinforcement_id) {
      reinfContext = await getReinforcementContextForBlueprint(
        supabase,
        user.id,
        doc.source_reinforcement_id as string
      );
    }

    console.info("[test-prep] TEST_PREP_BLUEPRINT_START", {
      code: "TEST_PREP_BLUEPRINT_START",
      sourceType: doc.source_type,
      creditMode,
      hasMonthlyPlan: !!monthlyContext,
      hasEvaluation: !!evalContext,
      hasReinforcement: !!reinfContext,
    });

    const blueprintModel = GEMINI_FLASH_MODEL;

    console.info("[test-prep] TEST_PREP_BLUEPRINT_MODEL_SELECTED", {
      code: "TEST_PREP_BLUEPRINT_MODEL_SELECTED",
      modelFamily: blueprintModel,
    });

    let prompt: string;
    let evalSafetyMetadata: {
      safeContextApplied: boolean;
      dataSafetyCheckApplied: boolean;
      teacherReviewRequired: boolean;
    } | null = null;

    if (doc.source_type === "evaluation") {
      const rawUntrusted: Record<string, string> = {
        title: (doc.title as string) ?? "",
        subject: (doc.subject as string) ?? "",
        level: (doc.level as string | null) ?? "",
        courseName: courseName ?? "",
        contentsText: (doc.contents_text as string | null) ?? "",
        objectiveText: (doc.objective_text as string | null) ?? "",
        skillsText: (doc.skills_text as string | null) ?? "",
        instructionsText: (doc.instructions_text as string | null) ?? "",
        studyTipsText: (doc.study_tips_text as string | null) ?? "",
        evalTitle: evalContext?.evalTitle ?? "",
        evalSubject: evalContext?.evalSubject ?? "",
      };

      const boundedOaCodes = (evalContext?.oaCodes ?? []).slice(0, 20).map((c) => c.slice(0, 100));
      boundedOaCodes.forEach((code, idx) => {
        rawUntrusted[`oaCode_${idx}`] = code;
      });

      const safetyPrep = prepareFreeTextPayloadForAi(rawUntrusted);
      if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
        return { ok: false, error: safetyPrep.teacherMessage || "Datos sensibles detectados." };
      }

      evalSafetyMetadata = safetyPrep.safetyMetadata;
      const sanitized = safetyPrep.sanitizedFields;
      const sanitizedOaCodes: string[] = [];
      boundedOaCodes.forEach((_, idx) => {
        const codeVal = sanitized[`oaCode_${idx}`];
        if (typeof codeVal === "string" && codeVal.trim().length > 0) {
          sanitizedOaCodes.push(codeVal);
        }
      });

      const safeContext = buildEvaluationAiSafeContext({
        purpose: "suggest_blueprint",
        subject: sanitized.subject,
        level: sanitized.level || null,
        courseName: sanitized.courseName || null,
        contentsText: sanitized.contentsText || null,
        objectiveText: sanitized.objectiveText || null,
        skillsText: sanitized.skillsText || null,
        instructionsText: sanitized.instructionsText || null,
      });

      if (safeContext.blocked) {
        return { ok: false, error: safeContext.teacherMessage || "Datos sensibles detectados." };
      }

      prompt =
        buildTestPrepBlueprintPrompt({
          doc: {
            title: sanitized.title,
            subject: sanitized.subject,
            level: sanitized.level || null,
            source_type: doc.source_type as string,
            question_types: (doc.question_types as string[]) ?? [],
            difficulty: doc.difficulty as string,
            include_answers: doc.include_answers as boolean,
            total_questions: doc.total_questions as number | null,
            total_points: doc.total_points as number | null,
            contents_text: sanitized.contentsText || null,
            objective_text: sanitized.objectiveText || null,
            skills_text: sanitized.skillsText || null,
            instructions_text: sanitized.instructionsText || null,
            study_tips_text: sanitized.studyTipsText || null,
          },
          courseName: sanitized.courseName || null,
          monthlyContext: null,
          evalContext: evalContext
            ? {
                evalTitle: sanitized.evalTitle,
                evalSubject: sanitized.evalSubject || null,
                assessmentType: evalContext.assessmentType,
                oaCodes: sanitizedOaCodes,
              }
            : null,
          reinfContext: null,
          creditMode,
        }) +
        "\n\n" +
        safeContext.safePromptContext;
    } else {
      const rawUntrusted: Record<string, string> = {
        title: (doc.title as string) ?? "",
        subject: (doc.subject as string) ?? "",
        level: (doc.level as string | null) ?? "",
        courseName: courseName ?? "",
        contentsText: (doc.contents_text as string | null) ?? "",
        objectiveText: (doc.objective_text as string | null) ?? "",
        skillsText: (doc.skills_text as string | null) ?? "",
        instructionsText: (doc.instructions_text as string | null) ?? "",
        studyTipsText: (doc.study_tips_text as string | null) ?? "",
      };
      if (reinfContext) {
        rawUntrusted.reinfTitle = reinfContext.reinfTitle;
        rawUntrusted.reinfSummary = reinfContext.reinfSummary;
        if (reinfContext.reinfSubject) rawUntrusted.reinfSubject = reinfContext.reinfSubject;
        if (reinfContext.reinfLevel) rawUntrusted.reinfLevel = reinfContext.reinfLevel;
        if (reinfContext.learningObjective) rawUntrusted.reinfLearningObjective = reinfContext.learningObjective;
        if (reinfContext.teacherNotes) rawUntrusted.reinfTeacherNotes = reinfContext.teacherNotes;
      }

      const safetyPrep = prepareFreeTextPayloadForAi(rawUntrusted);
      if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
        return { ok: false, error: safetyPrep.teacherMessage || "Datos sensibles detectados." };
      }

      evalSafetyMetadata = safetyPrep.safetyMetadata;
      const sanitized = safetyPrep.sanitizedFields;

      const safeContext = buildEvaluationAiSafeContext({
        purpose: "suggest_blueprint",
        subject: sanitized.subject,
        level: sanitized.level || null,
        courseName: sanitized.courseName || null,
        contentsText: sanitized.contentsText || null,
        objectiveText: sanitized.objectiveText || null,
        skillsText: sanitized.skillsText || null,
        instructionsText: sanitized.instructionsText || null,
      });

      if (safeContext.blocked) {
        return { ok: false, error: safeContext.teacherMessage || "Datos sensibles detectados." };
      }

      const sanitizedReinfContext = reinfContext
        ? {
            reinfTitle: sanitized.reinfTitle || reinfContext.reinfTitle,
            reinfSummary: sanitized.reinfSummary || reinfContext.reinfSummary,
            reinfSubject: sanitized.reinfSubject || reinfContext.reinfSubject,
            reinfLevel: sanitized.reinfLevel || reinfContext.reinfLevel,
            learningObjective: sanitized.reinfLearningObjective || reinfContext.learningObjective,
            teacherNotes: sanitized.reinfTeacherNotes || reinfContext.teacherNotes,
          }
        : null;

      prompt =
        buildTestPrepBlueprintPrompt({
          doc: {
            title: sanitized.title,
            subject: sanitized.subject,
            level: sanitized.level || null,
            source_type: doc.source_type as string,
            question_types: (doc.question_types as string[]) ?? [],
            difficulty: doc.difficulty as string,
            include_answers: doc.include_answers as boolean,
            total_questions: doc.total_questions as number | null,
            total_points: doc.total_points as number | null,
            contents_text: safeContext.sanitizedContents || null,
            objective_text: safeContext.sanitizedObjectives || null,
            skills_text: safeContext.sanitizedSkills || null,
            instructions_text: safeContext.sanitizedInstructions || null,
            study_tips_text: sanitized.studyTipsText || null,
          },
          courseName: sanitized.courseName || null,
          monthlyContext,
          reinfContext: sanitizedReinfContext,
          creditMode,
        }) +
        "\n\n" +
        safeContext.safePromptContext;
    }

    console.info("[test-prep] TEST_PREP_BLUEPRINT_CONTEXT_READY", {
      code: "TEST_PREP_BLUEPRINT_CONTEXT_READY",
      creditMode,
      hasMonthlyPlan: !!monthlyContext,
      weeksCount: monthlyContext?.weeks.length ?? 0,
    });

    const { result: blueprint } = await runWithAiCredits({
      userId: user.id,
      operationType: "test_prep_suggest_blueprint",
      legacyEventType: "test_prep_suggest_blueprint",
      mode: creditMode,
      idempotencyKey: input?.idempotencyKey,
      metadata: {
        module: "Preparación de pruebas",
        section: "Blueprint",
        action: "suggest_blueprint",
        documentId,
      },
      execute: async (usageCtx) => {
        // Gemini call via resilient helper (SDK + REST fallback)
        const aiText = evalSafetyMetadata
          ? await runTestPrepBlueprintAiWithVerifiedSafety({
              model: blueprintModel,
              prompt,
              documentId,
              creditMode,
              safetyMetadata: evalSafetyMetadata,
              usageCtx,
              userId: user.id,
            })
          : await generateGeminiTextForTestPrepBlueprint({
              model: blueprintModel,
              prompt,
              documentId,
              creditMode,
              usageCtx,
              userId: user.id,
            });

        if (!aiText || !aiText.trim()) {
          console.error("[test-prep] TEST_PREP_BLUEPRINT_EMPTY_RESPONSE");
          throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
        }

        const trimmedResponse = aiText.trim();
        console.info("[test-prep] TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED", {
          code: "TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED",
          responseLength: trimmedResponse.length,
          firstChar: trimmedResponse[0],
          lastChar: trimmedResponse[trimmedResponse.length - 1],
          hasJsonFence: trimmedResponse.includes("```"),
          hasOpeningBrace: trimmedResponse.includes("{"),
          hasClosingBrace: trimmedResponse.includes("}"),
        });

        // Parse JSON
        let rawJson: unknown;
        try {
          rawJson = extractJsonObjectFromAiText(aiText);
        } catch {
          console.error("[test-prep] TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED", {
            code: "TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED",
            responseLength: trimmedResponse.length,
            firstChar: trimmedResponse[0],
            lastChar: trimmedResponse[trimmedResponse.length - 1],
            hasJsonFence: trimmedResponse.includes("```"),
            hasOpeningBrace: trimmedResponse.includes("{"),
            hasClosingBrace: trimmedResponse.includes("}"),
          });
          throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
        }

        // Validate and normalize schema
        let validated: TestPrepBlueprint;
        try {
          validated = validateTestPrepBlueprint(rawJson);
        } catch (schemaErr) {
          const raw = rawJson as Record<string, unknown>;
          console.error("[test-prep] TEST_PREP_BLUEPRINT_SCHEMA_INVALID", {
            code: "TEST_PREP_BLUEPRINT_SCHEMA_INVALID",
            errorName: schemaErr instanceof Error ? schemaErr.name : "SchemaError",
            hasVersion: "version" in (raw ?? {}),
            versionValue: (raw ?? {}).version,
            hasMaterialGoal: typeof (raw ?? {}).material_goal === "string",
            sectionsCount: Array.isArray((raw ?? {}).sections) ? (raw as Record<string, unknown[]>).sections.length : -1,
            hasEstimatedTotalQuestions: typeof (raw ?? {}).estimated_total_questions === "number",
          });
          throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
        }

        // Save to DB
        const { error: updateError } = await supabase
          .from("test_prep_documents")
          .update({
            blueprint_json: validated as Record<string, unknown>,
            status: "blueprint_ready",
          })
          .eq("id", documentId)
          .eq("user_id", user.id);

        if (updateError) {
          console.error("[test-prep] TEST_PREP_BLUEPRINT_DB_UPDATE_FAILED");
          throw new Error("TEST_PREP_BLUEPRINT_SAVE_FAILED");
        }

        console.info("[test-prep] TEST_PREP_BLUEPRINT_SUCCESS", {
          code: "TEST_PREP_BLUEPRINT_SUCCESS",
          sectionsCount: validated.sections.length,
          totalQuestions: validated.estimated_total_questions,
        });

        return validated;
      },
    });

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { documentId, blueprint } };
  } catch (err) {
    return safeError(err);
  }
}

// ─── MANUAL BLUEPRINT & QUESTIONS HELPERS ────────────────────────────────────

function isMathLikeSubject(subject: string | null | undefined): boolean {
  if (!subject) return false;
  return /matemátic|física|química|cálculo|álgebra|geometría|estadística|ciencias?/i.test(subject);
}

function normalizeManualQuestionTypes(value: unknown): TestPrepQuestionType[] {
  const raw = Array.isArray(value) ? (value as unknown[]) : [];
  const mapped = raw
    .filter((v): v is string => typeof v === "string")
    .map((v): string => {
      if (v === "multiple_choice") return "alternatives";
      if (v === "verdadero_falso" || v === "true_false_question") return "true_false";
      return v;
    })
    .filter((v): v is TestPrepQuestionType =>
      (TEST_PREP_QUESTION_TYPES as readonly string[]).includes(v)
    );
  const unique = [...new Set(mapped)];
  if (unique.length === 0) return ["alternatives", "short_answer", "reading_comprehension"];
  return unique.slice(0, 4);
}

function distributeQuestionsAcrossSections(total: number, count: number): number[] {
  if (count === 0) return [];
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}

function inferManualSectionTitle(type: TestPrepQuestionType, index: number): string {
  const titles: Record<TestPrepQuestionType, string> = {
    alternatives: "Selección múltiple",
    true_false: "Verdadero o falso",
    matching: "Relacionar columnas",
    fill_blank: "Completar espacios",
    short_answer: "Preguntas de respuesta corta",
    long_answer: "Desarrollo",
    problem_solving: "Resolución de problemas",
    calculation: "Cálculo",
    reading_comprehension: "Comprensión lectora",
    case_analysis: "Análisis de caso",
    mixed: "Sección mixta",
  };
  return titles[type] ?? `Sección ${index + 1}`;
}

function inferManualSkill(type: TestPrepQuestionType): string {
  const skills: Partial<Record<TestPrepQuestionType, string>> = {
    alternatives: "Reconocer y seleccionar la alternativa correcta",
    true_false: "Evaluar la veracidad de afirmaciones",
    matching: "Relacionar conceptos con sus definiciones",
    fill_blank: "Completar información en contexto",
    short_answer: "Explicar y sintetizar conceptos clave",
    long_answer: "Elaborar y fundamentar respuestas",
    problem_solving: "Aplicar conocimientos para resolver problemas",
    calculation: "Resolver operaciones y cálculos numéricos",
    reading_comprehension: "Comprender e interpretar textos",
    case_analysis: "Analizar situaciones y aplicar criterios",
    mixed: "Demostrar comprensión integral de los contenidos",
  };
  return skills[type] ?? "Demostrar comprensión de los contenidos";
}

function buildManualTestPrepBlueprint(doc: TestPrepDocument): TestPrepBlueprint {
  const now = new Date().toISOString();
  const types = normalizeManualQuestionTypes(doc.question_types);

  const totalQ =
    doc.total_questions && doc.total_questions > 0
      ? doc.total_questions
      : doc.credit_mode === "ahorro"
      ? 12
      : doc.credit_mode === "completo"
      ? 30
      : 20;

  const counts = distributeQuestionsAcrossSections(totalQ, types.length);
  const isMath = isMathLikeSubject(doc.subject);
  const ptsPerQ =
    doc.total_points && doc.total_points > 0
      ? Math.round((doc.total_points / totalQ) * 10) / 10
      : 1;

  const sectionDiff: "easy" | "medium" | "hard" =
    doc.difficulty === "easy" ? "easy" : doc.difficulty === "hard" ? "hard" : "medium";

  const firstContentLine = doc.contents_text
    ? doc.contents_text.trim().split("\n")[0]?.trim().slice(0, 200) || doc.subject
    : doc.subject;

  const sections: TestPrepBlueprintSection[] = types.map((type, i) => ({
    section_id: `s${i + 1}`,
    order_index: i,
    title: inferManualSectionTitle(type, i),
    question_type: type,
    topic: firstContentLine,
    skill: inferManualSkill(type),
    question_count: counts[i] ?? 5,
    points_per_question: ptsPerQ,
    difficulty: sectionDiff,
    instructions: `${inferManualSectionTitle(type, i)} — responde según las instrucciones de cada pregunta.`,
    answer_expectation:
      ["alternatives", "true_false", "matching", "fill_blank"].includes(type)
        ? "Respuesta única y precisa."
        : "Respuesta elaborada con argumentos basados en los contenidos.",
    requires_calculation_steps:
      isMath && (type === "calculation" || type === "problem_solving"),
  }));

  const materialGoal = doc.objective_text
    ? doc.objective_text.slice(0, 500).trim()
    : `Evaluar los contenidos de ${doc.subject}${doc.level ? ` para ${doc.level}` : ""}.`;

  return {
    version: 1,
    generated_at: now,
    source_summary: {
      source_type: doc.source_type as TestPrepBlueprint["source_summary"]["source_type"],
      subject: doc.subject,
      level: doc.level,
      used_monthly_plan: doc.source_type === "monthly_plan",
      selected_weeks_count: doc.source_week_ids?.length ?? 0,
      source_quality_notes: [
        "Estructura generada manualmente. Revisa y ajusta las secciones según tus necesidades.",
      ],
    },
    material_goal: materialGoal,
    estimated_total_questions: totalQ,
    estimated_total_points: doc.total_points ?? null,
    difficulty: doc.difficulty as "easy" | "mixed" | "hard",
    include_answers: doc.include_answers,
    recommended_duration_minutes: null,
    sections,
    answer_key_plan: {
      include_answer_key: doc.include_answers,
      explanation_level: "clear",
      include_calculation_steps: isMath,
      include_study_tips: false,
    },
    study_recommendations: doc.study_tips_text
      ? [doc.study_tips_text.slice(0, 300).trim()]
      : [],
    teacher_review_checklist: [
      "Verificar que los tipos de preguntas coincidan con los objetivos del material.",
      "Ajustar la distribución de preguntas entre secciones si es necesario.",
      "Revisar el nivel de dificultad de cada sección.",
    ],
    quality_notes: [
      "Esta estructura fue creada manualmente. Puedes editarla o regenerarla con IA en cualquier momento.",
    ],
  };
}

export async function createManualTestPrepBlueprint(
  documentId: string
): Promise<ActionResult<{ documentId: string; blueprint: TestPrepBlueprint }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    const raw = buildManualTestPrepBlueprint(doc as TestPrepDocument);
    const validated = validateTestPrepBlueprint(raw);

    const newStatus: TestPrepDocumentStatus =
      doc.status === "draft" ? "blueprint_ready" : (doc.status as TestPrepDocumentStatus);

    const { error: updateError } = await supabase
      .from("test_prep_documents")
      .update({
        blueprint_json: validated as Record<string, unknown>,
        status: newStatus,
      })
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (updateError) throw new Error("TEST_PREP_BLUEPRINT_SAVE_FAILED");

    console.info("[test-prep] TEST_PREP_MANUAL_BLUEPRINT_CREATED", {
      code: "TEST_PREP_MANUAL_BLUEPRINT_CREATED",
      sectionsCount: validated.sections.length,
      totalQuestions: validated.estimated_total_questions,
    });

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { documentId, blueprint: validated } };
  } catch (err) {
    return safeError(err);
  }
}

// ─── MANUAL QUESTIONS HELPERS ─────────────────────────────────────────────────

function buildManualOptions(questionType: TestPrepQuestionType): unknown | null {
  if (questionType === "alternatives") {
    return [
      { label: "A", text: "Opción A — editar con la respuesta correcta según el contenido trabajado" },
      { label: "B", text: "Opción B — distractor relacionado al tema" },
      { label: "C", text: "Opción C — distractor relacionado al tema" },
      { label: "D", text: "Opción D — distractor relacionado al tema" },
    ];
  }
  if (questionType === "true_false") {
    return [
      { label: "V", text: "Verdadero" },
      { label: "F", text: "Falso" },
    ];
  }
  return null;
}

function buildManualCorrectAnswer(questionType: TestPrepQuestionType): string {
  if (questionType === "alternatives") return "A";
  if (questionType === "true_false") return "Verdadero";
  if (questionType === "matching") return "Relacionar cada concepto con su definición según lo trabajado en clases.";
  if (questionType === "fill_blank") return "Respuesta esperada según el contenido — editar antes de usar.";
  if (questionType === "calculation") return "Ver pasos de cálculo abajo.";
  if (questionType === "problem_solving") return "Ver desarrollo paso a paso abajo.";
  return "Respuesta modelo — editar antes de usar.";
}

function buildManualQuestionText(
  questionType: TestPrepQuestionType,
  topic: string,
  index: number
): string {
  const topicText = topic ? ` sobre "${topic.slice(0, 60)}"` : "";
  const num = index + 1;
  if (questionType === "alternatives") {
    return `Pregunta de selección múltiple ${num}${topicText}. ¿Cuál de las siguientes alternativas es correcta?`;
  }
  if (questionType === "true_false") {
    return `Afirmación ${num}${topicText}: La siguiente afirmación es verdadera o falsa. [Editar con afirmación real basada en el contenido trabajado]`;
  }
  if (questionType === "matching") {
    return `Relaciona los conceptos de la columna izquierda con sus definiciones de la columna derecha${topicText}. [Editar con pares reales]`;
  }
  if (questionType === "fill_blank") {
    return `Completa el espacio en blanco${topicText}: La idea principal es _____________. [Editar con texto real]`;
  }
  if (questionType === "short_answer") {
    return `Explica brevemente${topicText}: ¿Cuál es la idea o concepto más importante que aprendiste? Justifica con al menos una razón.`;
  }
  if (questionType === "long_answer") {
    return `Desarrollo ${num}${topicText}: Analiza y fundamenta con argumentos basados en el contenido trabajado. [Editar con pregunta específica]`;
  }
  if (questionType === "problem_solving") {
    return `Problema ${num}${topicText}: Resuelve el siguiente problema mostrando todos los pasos de tu razonamiento. [Editar con problema real]`;
  }
  if (questionType === "calculation") {
    return `Cálculo ${num}${topicText}: Resuelve la siguiente operación mostrando los pasos. [Editar con operación real]`;
  }
  if (questionType === "reading_comprehension") {
    return `Lee el texto o ejemplo trabajado en clases${topicText}. ¿Qué información importante puedes identificar y por qué es relevante?`;
  }
  if (questionType === "case_analysis") {
    return `Analiza la siguiente situación${topicText} y aplica los criterios estudiados para dar una respuesta fundamentada. [Editar con caso real]`;
  }
  return `Pregunta ${num}${topicText}. [Editar con pregunta específica]`;
}

function buildManualExplanation(
  questionType: TestPrepQuestionType,
  section: TestPrepBlueprintSection
): string {
  const skill = section.skill ? ` La habilidad evaluada es: ${section.skill.slice(0, 100)}.` : "";
  if (questionType === "alternatives") {
    return `La opción A es la respuesta correcta.${skill} Editar esta explicación con el fundamento basado en el contenido trabajado.`;
  }
  if (questionType === "true_false") {
    return `La afirmación es verdadera.${skill} Editar esta explicación indicando por qué es verdadera o falsa según el contenido.`;
  }
  if (questionType === "calculation" || questionType === "problem_solving") {
    return `Ver los pasos de cálculo abajo.${skill} Editar con el desarrollo completo del problema.`;
  }
  return `Respuesta basada en el contenido trabajado.${skill} Editar con la explicación pedagógica correcta antes de usar el documento.`;
}

function buildManualCalculationSteps(
  questionType: TestPrepQuestionType,
  section: TestPrepBlueprintSection,
  subject: string | null
): string | null {
  if (!section.requires_calculation_steps && !isMathLikeSubject(subject)) return null;
  if (questionType !== "calculation" && questionType !== "problem_solving") return null;
  return "1. Identificar los datos del problema.\n2. Elegir la operación o procedimiento adecuado.\n3. Desarrollar paso a paso mostrando el trabajo.\n4. Verificar que la respuesta sea coherente con la pregunta.\n[Editar con el desarrollo real del problema]";
}

type ManualQuestionRow = {
  document_id: string;
  user_id: string;
  order_index: number;
  question_number: number;
  section_label: string | null;
  question_text: string;
  question_type: TestPrepQuestionType;
  options: unknown | null;
  correct_answer: string;
  explanation: string;
  calculation_steps: string | null;
  difficulty: "easy" | "medium" | "hard";
  topic: string | null;
  skill: string | null;
  points: number;
};

function buildManualTestPrepQuestionsFromBlueprint(args: {
  blueprint: TestPrepBlueprint;
  documentId: string;
  userId: string;
  subject: string | null;
}): ManualQuestionRow[] {
  const { blueprint, documentId, userId, subject } = args;
  const rows: ManualQuestionRow[] = [];
  let orderIndex = 0;
  let questionNumber = 1;

  // Target: 8–12 questions spread across sections, max 3 per section
  const totalSections = blueprint.sections.length;
  const totalTarget = Math.min(12, Math.max(8, totalSections * 2));
  const perSection = Math.max(1, Math.min(3, Math.floor(totalTarget / totalSections)));

  for (const section of blueprint.sections) {
    const sectionCount = Math.min(perSection, section.question_count, 3);
    const diff: "easy" | "medium" | "hard" =
      section.difficulty === "easy"
        ? "easy"
        : section.difficulty === "hard"
        ? "hard"
        : "medium";

    // For "mixed" type, rotate through sensible types
    const mixedTypes: TestPrepQuestionType[] = [
      "alternatives",
      "true_false",
      "short_answer",
      "reading_comprehension",
    ];

    for (let i = 0; i < sectionCount; i++) {
      const effectiveType: TestPrepQuestionType =
        section.question_type === "mixed"
          ? (mixedTypes[i % mixedTypes.length] as TestPrepQuestionType)
          : section.question_type;

      rows.push({
        document_id: documentId,
        user_id: userId,
        order_index: orderIndex,
        question_number: questionNumber,
        section_label: section.title,
        question_text: buildManualQuestionText(effectiveType, section.topic, i),
        question_type: effectiveType,
        options: buildManualOptions(effectiveType),
        correct_answer: buildManualCorrectAnswer(effectiveType),
        explanation: buildManualExplanation(effectiveType, section),
        calculation_steps: buildManualCalculationSteps(effectiveType, section, subject),
        difficulty: diff,
        topic: section.topic || null,
        skill: section.skill || null,
        points: section.points_per_question > 0 ? section.points_per_question : 1,
      });

      orderIndex++;
      questionNumber++;
    }
  }

  return rows;
}

export async function createManualTestPrepQuestions(
  documentId: string,
  input?: { replaceExisting?: boolean }
): Promise<ActionResult<{ documentId: string; questionsCount: number }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, status, blueprint_json, subject")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");
    if (!doc.blueprint_json) throw new Error("NO_BLUEPRINT_FOR_GENERATION");

    let blueprint: TestPrepBlueprint;
    try {
      blueprint = validateTestPrepBlueprint(doc.blueprint_json);
    } catch {
      throw new Error("NO_BLUEPRINT_FOR_GENERATION");
    }

    const replaceExisting = input?.replaceExisting === true;

    const { data: existingQuestions } = await supabase
      .from("test_prep_questions")
      .select("id")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .limit(1);

    if (existingQuestions && existingQuestions.length > 0 && !replaceExisting) {
      throw new Error("QUESTIONS_ALREADY_EXIST");
    }

    const rows = buildManualTestPrepQuestionsFromBlueprint({
      blueprint,
      documentId,
      userId: user.id,
      subject: doc.subject as string | null,
    });

    if (replaceExisting) {
      await supabase
        .from("test_prep_questions")
        .delete()
        .eq("document_id", documentId)
        .eq("user_id", user.id);
    }

    const { error: insertError } = await supabase
      .from("test_prep_questions")
      .insert(rows);

    if (insertError) throw new Error("TEST_PREP_QUESTIONS_SAVE_FAILED");

    const realTotal = rows.length;
    const realPoints = rows.reduce((s, q) => s + q.points, 0);

    const { error: updateError } = await supabase
      .from("test_prep_documents")
      .update({ status: "generated", total_questions: realTotal, total_points: realPoints })
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (updateError) throw new Error("TEST_PREP_QUESTIONS_SAVE_FAILED");

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { documentId, questionsCount: realTotal } };
  } catch (err) {
    return safeError(err);
  }
}

export async function saveTestPrepBlueprint(
  documentId: string,
  blueprint: unknown
): Promise<ActionResult<{ documentId: string; blueprint: TestPrepBlueprint }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    // Validate schema before saving
    let validated: TestPrepBlueprint;
    try {
      validated = validateTestPrepBlueprint(blueprint);
    } catch {
      throw new Error("TEST_PREP_BLUEPRINT_GENERATION_FAILED");
    }

    const newStatus = doc.status === "draft" ? "blueprint_ready" : doc.status;

    const { error: updateError } = await supabase
      .from("test_prep_documents")
      .update({
        blueprint_json: validated as Record<string, unknown>,
        status: newStatus,
      })
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (updateError) throw new Error("TEST_PREP_BLUEPRINT_SAVE_FAILED");

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { documentId, blueprint: validated } };
  } catch (err) {
    return safeError(err);
  }
}

export async function generateTestPrepQuestions(
  documentId: string,
  input?: { creditMode?: TestPrepCreditMode; replaceExisting?: boolean; idempotencyKey?: string }
): Promise<ActionResult<{ documentId: string; questionsCount: number }>> {
  try {
    try {
      await requireCurrentLegalAcceptance();
    } catch (error) {
      if (isLegalAcceptanceRequiredError(error)) {
        return { ok: false, error: error.message, code: error.code };
      }
      throw error;
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");
    if (!doc.blueprint_json) throw new Error("NO_BLUEPRINT_FOR_GENERATION");

    let blueprint: TestPrepBlueprint;
    try {
      blueprint = validateTestPrepBlueprint(doc.blueprint_json);
    } catch {
      throw new Error("NO_BLUEPRINT_FOR_GENERATION");
    }

    const rawMode = input?.creditMode ?? (doc.credit_mode as TestPrepCreditMode) ?? "standard";
    const creditMode: TestPrepCreditMode = (TEST_PREP_CREDIT_MODES as readonly string[]).includes(
      rawMode
    )
      ? (rawMode as TestPrepCreditMode)
      : "standard";

    const replaceExisting = input?.replaceExisting === true;

    const { data: existingQuestions } = await supabase
      .from("test_prep_questions")
      .select("id")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .limit(1);

    if (existingQuestions && existingQuestions.length > 0 && !replaceExisting) {
      throw new Error("QUESTIONS_ALREADY_EXIST");
    }

    const questionsModel = GEMINI_FLASH_MODEL;

    console.info("[test-prep] TEST_PREP_GENERATE_QUESTIONS_START", {
      code: "TEST_PREP_GENERATE_QUESTIONS_START",
      creditMode,
      sourceType: doc.source_type,
      hasBlueprint: true,
      sectionsCount: blueprint.sections.length,
    });

    console.info("[test-prep] TEST_PREP_GENERATE_QUESTIONS_MODEL_SELECTED", {
      code: "TEST_PREP_GENERATE_QUESTIONS_MODEL_SELECTED",
      modelFamily: questionsModel,
    });

    let monthlyContext: Awaited<
      ReturnType<typeof getMonthlyPlanContextForBlueprint>
    > | null = null;
    if (
      doc.source_type === "monthly_plan" &&
      doc.source_plan_id &&
      Array.isArray(doc.source_week_ids) &&
      (doc.source_week_ids as string[]).length > 0
    ) {
      monthlyContext = await getMonthlyPlanContextForBlueprint(
        supabase,
        user.id,
        doc.source_plan_id as string,
        doc.source_week_ids as string[]
      );
    }

    let reinfContext: Awaited<ReturnType<typeof getReinforcementContextForBlueprint>> | null = null;
    if (doc.source_type === "reinforcement" && doc.source_reinforcement_id) {
      reinfContext = await getReinforcementContextForBlueprint(
        supabase,
        user.id,
        doc.source_reinforcement_id as string
      );
    }

    // Los OA de la evaluación base también van a las preguntas. El documento puede seguir apuntando a una
    // evaluación borrada (no hay clave foránea): en ese caso se genera sin sus OA.
    let oaCodes: string[] = [];
    if (doc.source_type === "evaluation" && doc.source_evaluation_id) {
      try {
        ({ oaCodes } = await getEvaluationContextForBlueprint(supabase, user.id, doc.source_evaluation_id as string));
      } catch (error) {
        if (resolveErrorCode(error) !== "EVALUATION_NOT_FOUND") throw error;
      }
    }

    const safeContext = buildEvaluationAiSafeContext({
      purpose: "generate_questions",
      subject: doc.subject as string,
      level: doc.level as string | null,
      contentsText: doc.contents_text as string | null,
      objectiveText: doc.objective_text as string | null,
      skillsText: doc.skills_text as string | null,
      instructionsText: doc.instructions_text as string | null,
    });

    if (safeContext.blocked) {
      return { ok: false, error: safeContext.teacherMessage || "Datos sensibles detectados." };
    }

    const prompt = buildTestPrepQuestionsPrompt({
      doc: {
        title: doc.title as string,
        subject: doc.subject as string,
        level: doc.level as string | null,
        difficulty: doc.difficulty as string,
        include_answers: doc.include_answers as boolean,
        contents_text: safeContext.sanitizedContents || null,
        objective_text: safeContext.sanitizedObjectives || null,
        skills_text: safeContext.sanitizedSkills || null,
        instructions_text: safeContext.sanitizedInstructions || null,
        study_tips_text: doc.study_tips_text as string | null,
      },
      blueprint,
      creditMode,
      monthlyContext,
      oaCodes,
      reinfContext,
    });
    // Las instrucciones de seguridad son texto propio de Profe A+ (mencionan "calificacion final",
    // "promocion", "sancion"): se agregan DESPUES del filtro de datos para que no se bloqueen a si mismas.
    const trustedSafetySuffix = safeContext.safePromptContext;

    console.info("[test-prep] TEST_PREP_GENERATE_QUESTIONS_CONTEXT_READY", {
      code: "TEST_PREP_GENERATE_QUESTIONS_CONTEXT_READY",
      creditMode,
      sectionsCount: blueprint.sections.length,
      hasMonthlyPlan: !!monthlyContext,
      hasReinforcement: !!reinfContext,
      replaceExisting,
    });

    const { result: questionsCount } = await runWithAiCredits({
      userId: user.id,
      operationType: "test_prep_generate_document",
      legacyEventType: "test_prep_generate_document",
      mode: creditMode,
      idempotencyKey: input?.idempotencyKey,
      metadata: {
        module: "Preparación de pruebas",
        section: "Preguntas",
        action: "generate_questions",
        documentId,
      },
      execute: async (usageCtx) => {
        const aiText = await generateGeminiTextForTestPrepQuestions({
          model: questionsModel,
          prompt,
          trustedSafetySuffix,
          documentId,
          creditMode,
          usageCtx,
          userId: user.id,
        });

        if (!aiText || !aiText.trim()) {
          console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_EMPTY_RESPONSE", {
            code: "TEST_PREP_GENERATE_QUESTIONS_EMPTY_RESPONSE",
          });
          throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
        }

        console.info("[test-prep] TEST_PREP_GENERATE_QUESTIONS_RESPONSE_RECEIVED", {
          code: "TEST_PREP_GENERATE_QUESTIONS_RESPONSE_RECEIVED",
          responseLength: aiText.trim().length,
          hasOpeningBrace: aiText.includes("{"),
          hasClosingBrace: aiText.includes("}"),
        });

        let rawJson: unknown;
        try {
          rawJson = extractJsonObjectFromAiText(aiText);
        } catch {
          console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_JSON_EXTRACT_FAILED", {
            code: "TEST_PREP_GENERATE_QUESTIONS_JSON_EXTRACT_FAILED",
            responseLength: aiText.trim().length,
          });
          throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
        }

        let validated: GeneratedTestPrepQuestionsPayload;
        try {
          validated = validateGeneratedQuestionsPayload(rawJson);
        } catch (schemaErr) {
          console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_SCHEMA_INVALID", {
            code: "TEST_PREP_GENERATE_QUESTIONS_SCHEMA_INVALID",
            errorName: schemaErr instanceof Error ? schemaErr.name : "SchemaError",
          });
          throw new Error("TEST_PREP_QUESTIONS_GENERATION_FAILED");
        }

        if (replaceExisting) {
          await supabase
            .from("test_prep_questions")
            .delete()
            .eq("document_id", documentId)
            .eq("user_id", user.id);
        }

        const rows = validated.questions.map((q) => ({
          document_id: documentId,
          user_id: user.id,
          order_index: q.order_index,
          question_number: q.question_number,
          section_label: q.section_label,
          question_text: q.question_text,
          question_type: q.question_type,
          options: q.options,
          correct_answer: q.correct_answer,
          explanation: q.explanation,
          calculation_steps: q.calculation_steps,
          difficulty: q.difficulty,
          topic: q.topic,
          skill: q.skill,
          points: q.points,
        }));

        const { error: insertError } = await supabase
          .from("test_prep_questions")
          .insert(rows);

        if (insertError) {
          console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_DB_INSERT_FAILED", {
            code: "TEST_PREP_GENERATE_QUESTIONS_DB_INSERT_FAILED",
            questionsCount: rows.length,
          });
          throw new Error("TEST_PREP_QUESTIONS_SAVE_FAILED");
        }

        const realTotal = validated.questions.length;
        const realPoints = validated.questions.reduce((s, q) => s + q.points, 0);

        const { error: updateError } = await supabase
          .from("test_prep_documents")
          .update({ status: "generated", total_questions: realTotal, total_points: realPoints })
          .eq("id", documentId)
          .eq("user_id", user.id);

        if (updateError) {
          console.error("[test-prep] TEST_PREP_GENERATE_QUESTIONS_DB_INSERT_FAILED", {
            code: "TEST_PREP_GENERATE_QUESTIONS_DB_INSERT_FAILED",
            message: "document status update failed",
          });
          throw new Error("TEST_PREP_QUESTIONS_SAVE_FAILED");
        }

        console.info("[test-prep] TEST_PREP_GENERATE_QUESTIONS_SUCCESS", {
          code: "TEST_PREP_GENERATE_QUESTIONS_SUCCESS",
          questionsCount: realTotal,
          creditMode,
        });

        return realTotal;
      },
    });

    revalidatePath("/app/preparacion-pruebas");
    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { documentId, questionsCount } };
  } catch (err) {
    return safeError(err);
  }
}

export async function updateTestPrepQuestion(
  questionId: string,
  input: {
    question_text?: string;
    options?: unknown;
    correct_answer?: string;
    explanation?: string;
    calculation_steps?: string | null;
    points?: number;
  }
): Promise<ActionResult<{ questionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: q, error: fetchError } = await supabase
      .from("test_prep_questions")
      .select("id, document_id, user_id")
      .eq("id", questionId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !q) throw new Error("QUESTION_NOT_FOUND");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, status")
      .eq("id", q.document_id as string)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    const updates: Record<string, unknown> = {};

    if (input.question_text !== undefined) {
      const t = typeof input.question_text === "string" ? input.question_text.trim() : "";
      if (!t || t.length > 3000) throw new Error("INVALID_INPUT");
      updates.question_text = t;
    }
    if (input.options !== undefined) {
      updates.options = input.options;
    }
    if (input.correct_answer !== undefined) {
      const a = typeof input.correct_answer === "string" ? input.correct_answer.trim() : "";
      if (!a || a.length > 2000) throw new Error("INVALID_INPUT");
      updates.correct_answer = a;
    }
    if (input.explanation !== undefined) {
      const e = typeof input.explanation === "string" ? input.explanation.trim() : "";
      if (e.length > 3000) throw new Error("INVALID_INPUT");
      updates.explanation = e;
    }
    if (input.calculation_steps !== undefined) {
      if (input.calculation_steps !== null) {
        const s = input.calculation_steps.trim();
        if (s.length > 3000) throw new Error("INVALID_INPUT");
        updates.calculation_steps = s || null;
      } else {
        updates.calculation_steps = null;
      }
    }
    if (input.points !== undefined) {
      if (typeof input.points !== "number" || input.points < 0 || input.points > 20) {
        throw new Error("INVALID_INPUT");
      }
      updates.points = input.points;
    }

    if (Object.keys(updates).length === 0) return { ok: true, data: { questionId } };

    const { error } = await supabase
      .from("test_prep_questions")
      .update(updates)
      .eq("id", questionId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath(`/app/preparacion-pruebas/${q.document_id as string}`);
    return { ok: true, data: { questionId } };
  } catch (err) {
    return safeError(err);
  }
}

export async function deleteTestPrepQuestion(
  questionId: string
): Promise<ActionResult<{ questionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: q, error: fetchError } = await supabase
      .from("test_prep_questions")
      .select("id, document_id, user_id")
      .eq("id", questionId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !q) throw new Error("QUESTION_NOT_FOUND");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, status")
      .eq("id", q.document_id as string)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");
    if (doc.status === "archived") throw new Error("DOCUMENT_ARCHIVED");
    if (doc.status === "published") throw new Error("DOCUMENT_PUBLISHED_CANNOT_EDIT");

    const { error } = await supabase
      .from("test_prep_questions")
      .delete()
      .eq("id", questionId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath(`/app/preparacion-pruebas/${q.document_id as string}`);
    return { ok: true, data: { questionId } };
  } catch (err) {
    return safeError(err);
  }
}

// ─── EXPORT ───────────────────────────────────────────────────────────────────

export async function exportTestPrepDocumentDocx(
  documentId: string,
  version: "student" | "teacher" = "teacher"
): Promise<ActionResult<{ exportId: string; filename: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select(
        "id, user_id, title, subject, level, instructions_text, study_tips_text, include_answers, total_questions, total_points, status, created_at"
      )
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");

    if (!["generated", "reviewed"].includes(doc.status as string)) {
      return {
        ok: false,
        error:
          "El material debe tener preguntas generadas antes de exportar. Genera las preguntas primero.",
        code: "DOCUMENT_NOT_READY_FOR_EXPORT",
      };
    }

    const { data: questions, error: qError } = await supabase
      .from("test_prep_questions")
      .select(
        "id, order_index, question_number, section_label, question_text, question_type, options, correct_answer, explanation, calculation_steps, points"
      )
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("order_index", { ascending: true });

    if (qError || !questions || questions.length === 0) {
      return {
        ok: false,
        error:
          "Este material no tiene preguntas. Genera las preguntas primero.",
        code: "NO_QUESTIONS_TO_EXPORT",
      };
    }

    const buffer = await buildTestPrepDocxBuffer({
      document: {
        title: doc.title as string,
        subject: doc.subject as string,
        level: (doc.level as string | null) ?? null,
        instructions_text: (doc.instructions_text as string | null) ?? null,
        study_tips_text: (doc.study_tips_text as string | null) ?? null,
        include_answers: (doc.include_answers as boolean) ?? false,
        total_questions: (doc.total_questions as number | null) ?? null,
        total_points: (doc.total_points as number | null) ?? null,
        created_at: doc.created_at as string,
      },
      questions: questions as {
        order_index: number;
        question_number: number;
        section_label: string | null;
        question_text: string;
        question_type: string;
        options: unknown;
        correct_answer: string | null;
        explanation: string | null;
        calculation_steps: string | null;
        points: number;
      }[],
      version,
    });

    const slug = sanitizeFilename(doc.title as string);
    const ts = new Date()
      .toISOString()
      .replace(/[-:T]/g, "")
      .slice(0, 12);
    const versionSuffix = version === "student" ? "-estudiante" : "-docente";
    // sufijo unico: la marca de tiempo llega al minuto y Storage no sobrescribe
    const filename = `preparacion-prueba-${slug}${versionSuffix}-${ts}-${crypto.randomBytes(3).toString("hex")}.docx`;
    const storagePath = `${user.id}/${documentId}/${filename}`;

    const { error: uploadError } = await supabase.storage
      .from("test-prep-exports")
      .upload(storagePath, buffer, {
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        upsert: false,
      });

    if (uploadError) {
      console.error("[TEST_PREP_EXPORT_UPLOAD_FAILED]", {
        code: "UPLOAD_FAILED",
      });
      throw new Error("TEST_PREP_EXPORT_UPLOAD_FAILED");
    }

    const { data: exportRow, error: insertError } = await supabase
      .from("test_prep_exports")
      .insert({
        document_id: documentId,
        user_id: user.id,
        format: "docx",
        storage_bucket: "test-prep-exports",
        storage_path: storagePath,
        file_size_bytes: buffer.byteLength,
        status: "ready",
      })
      .select("id")
      .single();

    if (insertError || !exportRow) {
      try {
        await supabase.storage.from("test-prep-exports").remove([storagePath]);
      } catch (cleanErr) {
        console.error("[TEST_PREP_STORAGE_COMPENSATION_FAILED]", safeErrorInfo(cleanErr));
      }
      console.error("[TEST_PREP_EXPORT_DB_INSERT_FAILED]", {
        code: "DB_INSERT_FAILED",
      });
      throw new Error("UNKNOWN_ERROR");
    }

    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { exportId: exportRow.id as string, filename } };
  } catch (err) {
    return safeError(err);
  }
}

export async function exportTestPrepDocumentPdf(
  documentId: string,
  version: "student" | "teacher" = "teacher"
): Promise<ActionResult<{ exportId: string; filename: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select(
        "id, user_id, title, subject, level, instructions_text, study_tips_text, include_answers, total_questions, total_points, status, created_at"
      )
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");

    if (!["generated", "reviewed"].includes(doc.status as string)) {
      return {
        ok: false,
        error:
          "El material debe tener preguntas generadas antes de exportar. Genera las preguntas primero.",
        code: "DOCUMENT_NOT_READY_FOR_EXPORT",
      };
    }

    const { data: questions, error: qError } = await supabase
      .from("test_prep_questions")
      .select(
        "id, order_index, question_number, section_label, question_text, question_type, options, correct_answer, explanation, calculation_steps, points"
      )
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("order_index", { ascending: true });

    if (qError || !questions || questions.length === 0) {
      return {
        ok: false,
        error:
          "Este material no tiene preguntas. Genera las preguntas primero.",
        code: "NO_QUESTIONS_TO_EXPORT",
      };
    }

    const buffer = await buildTestPrepPdfBuffer({
      document: {
        title: doc.title as string,
        subject: doc.subject as string,
        level: (doc.level as string | null) ?? null,
        instructions_text: (doc.instructions_text as string | null) ?? null,
        study_tips_text: (doc.study_tips_text as string | null) ?? null,
        include_answers: (doc.include_answers as boolean) ?? false,
        total_questions: (doc.total_questions as number | null) ?? null,
        total_points: (doc.total_points as number | null) ?? null,
        created_at: doc.created_at as string,
      },
      questions: questions as {
        order_index: number;
        question_number: number;
        section_label: string | null;
        question_text: string;
        question_type: string;
        options: unknown;
        correct_answer: string | null;
        explanation: string | null;
        calculation_steps: string | null;
        points: number;
      }[],
      version,
    });

    const slug = sanitizeFilename(doc.title as string);
    const ts = new Date()
      .toISOString()
      .replace(/[-:T]/g, "")
      .slice(0, 12);
    const versionSuffix = version === "student" ? "-estudiante" : "-docente";
    // sufijo unico: la marca de tiempo llega al minuto y Storage no sobrescribe
    const filename = `preparacion-prueba-${slug}${versionSuffix}-${ts}-${crypto.randomBytes(3).toString("hex")}.pdf`;
    const storagePath = `${user.id}/${documentId}/${filename}`;

    const { error: uploadError } = await supabase.storage
      .from("test-prep-exports")
      .upload(storagePath, buffer, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      console.error("[TEST_PREP_PDF_EXPORT_UPLOAD_FAILED]", {
        code: "UPLOAD_FAILED",
      });
      throw new Error("TEST_PREP_EXPORT_UPLOAD_FAILED");
    }

    const { data: exportRow, error: insertError } = await supabase
      .from("test_prep_exports")
      .insert({
        document_id: documentId,
        user_id: user.id,
        format: "pdf",
        storage_bucket: "test-prep-exports",
        storage_path: storagePath,
        file_size_bytes: buffer.byteLength,
        status: "ready",
      })
      .select("id")
      .single();

    if (insertError || !exportRow) {
      try {
        await supabase.storage.from("test-prep-exports").remove([storagePath]);
      } catch (cleanErr) {
        console.error("[TEST_PREP_STORAGE_COMPENSATION_FAILED]", safeErrorInfo(cleanErr));
      }
      console.error("[TEST_PREP_PDF_EXPORT_DB_INSERT_FAILED]", {
        code: "DB_INSERT_FAILED",
      });
      throw new Error("UNKNOWN_ERROR");
    }

    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { exportId: exportRow.id as string, filename } };
  } catch (err) {
    return safeError(err);
  }
}

// ─── SHARE LINKS ──────────────────────────────────────────────────────────────

function createShareToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function hashShareToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getShareBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.APP_URL ??
    "https://profeaplus.com"
  ).replace(/\/$/, "");
}

export async function createTestPrepShareLink(input: {
  documentId: string;
  exportId?: string;
  expiresInDays?: number;
}): Promise<
  ActionResult<{ linkId: string; shareUrl: string; expiresAt: string | null }>
> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    await assertResourceWithinLimit(user.id, "active_share_links");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, status, user_id")
      .eq("id", input.documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");

    if (!["generated", "reviewed"].includes(doc.status as string)) {
      return {
        ok: false,
        error:
          "El material debe tener preguntas generadas antes de crear un link.",
        code: "DOCUMENT_NOT_READY_FOR_SHARE",
      };
    }

    const { count: qCount } = await supabase
      .from("test_prep_questions")
      .select("id", { count: "exact", head: true })
      .eq("document_id", input.documentId)
      .eq("user_id", user.id);

    if (!qCount || qCount === 0) {
      return {
        ok: false,
        error:
          "El material no tiene preguntas. Genera las preguntas primero.",
        code: "NO_QUESTIONS_TO_SHARE",
      };
    }

    // PROFEA-19: el enlace publico es para estudiantes; nunca puede apuntar a la version docente
    // (lleva la clave de respuestas).
    let exportId: string;

    if (input.exportId) {
      const { data: exp, error: expError } = await supabase
        .from("test_prep_exports")
        .select("id, status, storage_path")
        .eq("id", input.exportId)
        .eq("document_id", input.documentId)
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .single();

      if (expError || !exp || exp.status !== "ready" || !/-estudiante-\d{12}(-[0-9a-f]{6})?\.docx$/.test(String(exp.storage_path))) {
        return {
          ok: false,
          error:
            "El DOCX indicado no está disponible para estudiantes. Crea el link sin elegir un archivo.",
          code: "EXPORT_NOT_READY",
        };
      }
      exportId = exp.id as string;
    } else {
      const studentExport = await exportTestPrepDocumentDocx(input.documentId, "student");
      if (!studentExport.ok) return studentExport;
      exportId = studentExport.data.exportId;
    }

    const token = createShareToken();
    const tokenHash = hashShareToken(token);
    const days = input.expiresInDays ?? 14;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    const { data: link, error: insertError } = await supabase
      .from("test_prep_share_links")
      .insert({
        document_id: input.documentId,
        user_id: user.id,
        export_id: exportId,
        token_hash: tokenHash,
        allowed_formats: ["docx"],
        expires_at: expiresAt,
        download_count: 0,
      })
      .select("id")
      .single();

    if (insertError || !link) {
      console.error("[TEST_PREP_SHARE_LINK_INSERT_FAILED]", {
        code: "DB_INSERT_FAILED",
      });
      throw new Error("UNKNOWN_ERROR");
    }

    const shareUrl = `${getShareBaseUrl()}/compartir/material/${token}`;

    revalidatePath(`/app/preparacion-pruebas/${input.documentId}`);
    return {
      ok: true,
      data: { linkId: link.id as string, shareUrl, expiresAt },
    };
  } catch (err) {
    return safeError(err);
  }
}

export async function revokeTestPrepShareLink(
  linkId: string
): Promise<ActionResult<{ linkId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: link, error: fetchError } = await supabase
      .from("test_prep_share_links")
      .select("id, document_id, user_id, revoked_at")
      .eq("id", linkId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !link) throw new Error("SHARE_LINK_NOT_FOUND");
    if (link.revoked_at) {
      return { ok: false, error: "Este link ya fue revocado.", code: "ALREADY_REVOKED" };
    }

    const { error } = await supabase
      .from("test_prep_share_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", linkId)
      .eq("user_id", user.id);

    if (error) throw new Error("UNKNOWN_ERROR");

    revalidatePath(`/app/preparacion-pruebas/${link.document_id as string}`);
    return { ok: true, data: { linkId } };
  } catch (err) {
    return safeError(err);
  }
}

// ─── QUESTION BANK INTEGRATION (T08) ──────────────────────────────────────────

export async function getQuestionBankItemsForTestPrep(filters?: {
  subject?: string;
  difficulty?: string;
}): Promise<
  ActionResult<
    Array<{
      id: string;
      question_text: string;
      answer_key: string | null;
      explanation: string | null;
      question_type: string;
      subject: string | null;
      difficulty: string;
    }>
  >
> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    let query = supabase
      .from("question_bank_items")
      .select("id, question_text, answer_key, explanation, question_type, subject, difficulty")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (filters?.subject) query = query.eq("subject", filters.subject);
    if (filters?.difficulty) query = query.eq("difficulty", filters.difficulty);

    const { data, error } = await query;
    if (error) throw new Error("UNKNOWN_ERROR");

    return { ok: true, data: data ?? [] };
  } catch (err) {
    return safeError(err);
  }
}

export async function importQuestionBankItemsToTestPrep(
  documentId: string,
  questionBankItemIds: string[]
): Promise<ActionResult<{ importedCount: number }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, user_id, status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");

    if (questionBankItemIds.length === 0) {
      return { ok: true, data: { importedCount: 0 } };
    }

    const { data: bankItems, error: bankError } = await supabase
      .from("question_bank_items")
      .select("id, question_text, answer_key, explanation, question_type, difficulty, subject")
      .in("id", questionBankItemIds)
      .eq("user_id", user.id);

    if (bankError || !bankItems || bankItems.length === 0) {
      throw new Error("QUESTION_BANK_ITEM_NOT_FOUND");
    }

    const { data: existingQuestions } = await supabase
      .from("test_prep_questions")
      .select("question_number, order_index, question_text")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("question_number", { ascending: false });

    let startNum = 1;
    let startIdx = 0;
    const existingTexts = new Set<string>();

    if (existingQuestions && existingQuestions.length > 0) {
      startNum = Math.max(...existingQuestions.map((q) => q.question_number)) + 1;
      startIdx = Math.max(...existingQuestions.map((q) => q.order_index)) + 1;
      for (const eq of existingQuestions) {
        existingTexts.add(eq.question_text.trim().toLowerCase());
      }
    }

    const toInsert = [];
    for (const item of bankItems) {
      const normText = item.question_text.trim().toLowerCase();
      if (existingTexts.has(normText)) continue;
      existingTexts.add(normText);

      toInsert.push({
        document_id: documentId,
        user_id: user.id,
        question_number: startNum++,
        order_index: startIdx++,
        question_text: item.question_text,
        question_type: item.question_type === "open" ? "short_answer" : item.question_type,
        correct_answer: item.answer_key || "Ver respuesta esperada",
        explanation: item.explanation || "Pregunta importada desde Banco de Preguntas.",
        difficulty: item.difficulty || "medium",
        points: 1,
      });
    }

    if (toInsert.length > 0) {
      const { error: insertError } = await supabase
        .from("test_prep_questions")
        .insert(toInsert);

      if (insertError) throw new Error("TEST_PREP_QUESTIONS_SAVE_FAILED");

      if (doc.status === "draft" || doc.status === "blueprint_ready") {
        await supabase
          .from("test_prep_documents")
          .update({ status: "generated" })
          .eq("id", documentId)
          .eq("user_id", user.id);
      }
    }

    revalidatePath(`/app/preparacion-pruebas/${documentId}`);
    return { ok: true, data: { importedCount: toInsert.length } };
  } catch (err) {
    return safeError(err);
  }
}

export async function saveTestPrepQuestionsToBank(
  documentId: string,
  questionIds: string[]
): Promise<ActionResult<{ savedCount: number }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("AUTH_REQUIRED");

    const { data: doc, error: docError } = await supabase
      .from("test_prep_documents")
      .select("id, user_id, subject, level")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docError || !doc) throw new Error("DOCUMENT_NOT_FOUND");

    const { data: questions, error: qError } = await supabase
      .from("test_prep_questions")
      .select("id, question_text, correct_answer, explanation, question_type, difficulty, topic, skill")
      .in("id", questionIds)
      .eq("document_id", documentId)
      .eq("user_id", user.id);

    if (qError || !questions || questions.length === 0) {
      throw new Error("QUESTION_NOT_FOUND");
    }

    const toInsert = questions.map((q) => ({
      user_id: user.id,
      question_text: q.question_text,
      answer_key: q.correct_answer,
      explanation: q.explanation,
      question_type: q.question_type === "short_answer" ? "open" : q.question_type,
      subject: doc.subject,
      level: doc.level,
      skill: q.skill,
      difficulty: q.difficulty || "medium",
      source_type: "ai",
      status: "active",
    }));

    const { error: insertError } = await supabase
      .from("question_bank_items")
      .insert(toInsert);

    if (insertError) throw new Error("UNKNOWN_ERROR");

    return { ok: true, data: { savedCount: toInsert.length } };
  } catch (err) {
    return safeError(err);
  }
}
