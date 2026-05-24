"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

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
};

export type TestPrepDocumentDetail = TestPrepDocument & {
  questions: TestPrepQuestion[];
  exports: TestPrepExportSummary[];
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
};

export type CreateTestPrepDocumentInput = {
  title: string;
  subject: string;
  level?: string | null;
  course_id?: string | null;
  source_type?: TestPrepSourceType;
  source_plan_id?: string | null;
  source_week_ids?: string[];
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

export type UpdateTestPrepDocumentInput = {
  title?: string;
  subject?: string;
  level?: string | null;
  course_id?: string | null;
  source_type?: TestPrepSourceType;
  source_plan_id?: string | null;
  source_week_ids?: string[];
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

// ─── SERVER ACTIONS ───────────────────────────────────────────────────────────

export async function getTestPrepCreationContext(): Promise<
  ActionResult<TestPrepCreationContext>
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return safeError(new Error("AUTH_REQUIRED"));

  const [coursesRes, plansRes, weeksRes] = await Promise.all([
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
  ]);

  return {
    ok: true,
    data: {
      courses: (coursesRes.data ?? []) as TestPrepCreationContext["courses"],
      monthlyPlans: (plansRes.data ?? []) as TestPrepCreationContext["monthlyPlans"],
      monthlyPlanWeeks: (weeksRes.data ?? []) as TestPrepCreationContext["monthlyPlanWeeks"],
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

  const [questionsRes, exportsRes] = await Promise.all([
    supabase
      .from("test_prep_questions")
      .select("*")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("order_index", { ascending: true }),
    supabase
      .from("test_prep_exports")
      .select("id, format, status, file_size_bytes, created_at, expires_at")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  return {
    ok: true,
    data: {
      ...(doc as TestPrepDocument),
      questions: (questionsRes.data ?? []) as TestPrepQuestion[],
      exports: (exportsRes.data ?? []) as TestPrepExportSummary[],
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
    if (sourceType === "reinforcement" || sourceType === "evaluation")
      throw new Error("SOURCE_TYPE_NOT_IMPLEMENTED");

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
      .select("id, status, source_type, source_plan_id")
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
      input.source_week_ids !== undefined;

    if (isChangingSource) {
      if (input.source_type !== undefined) {
        if (!(TEST_PREP_SOURCE_TYPES as readonly string[]).includes(input.source_type))
          throw new Error("INVALID_SOURCE_TYPE");
        if (
          input.source_type === "reinforcement" ||
          input.source_type === "evaluation"
        )
          throw new Error("SOURCE_TYPE_NOT_IMPLEMENTED");
        updates.source_type = input.source_type;
      }

      if (effectiveSourceType === "manual") {
        updates.source_plan_id = null;
        updates.source_week_ids = [];
      } else if (effectiveSourceType === "monthly_plan") {
        const planId =
          input.source_plan_id !== undefined
            ? input.source_plan_id
            : (existing.source_plan_id as string | null);
        if (!planId) throw new Error("MONTHLY_PLAN_NOT_FOUND");
        await assertMonthlyPlanOwnership(supabase, user.id, planId);
        updates.source_plan_id = planId;

        if (input.source_week_ids !== undefined) {
          const weekIds = normalizeUuidArray(input.source_week_ids);
          if (weekIds.length > LIMITS.sourceWeekIdsMax)
            throw new Error("INVALID_INPUT:source_week_ids");
          if (weekIds.length > 0)
            await assertMonthlyWeeksOwnership(supabase, user.id, planId, weekIds);
          updates.source_week_ids = weekIds;
        }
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
