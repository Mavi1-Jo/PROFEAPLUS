"use server";
import { AiOutputError, isNonEmptyText, parseAiObject } from "@/lib/ai/output-validation";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, DATA_LIMITS } from "@/lib/data-limits";
import { prepareFreeTextPayloadForAi } from "@/lib/ai-safety/data-safety-check";
import { toAiActionErrorMessage, AI_AUTH_REQUIRED_CODE, AI_SESSION_EXPIRED_MESSAGE } from "@/lib/ai/action-error";

export type QuestionBankItem = {
  id: string;
  user_id: string;
  course_id: string | null;
  source_evaluation_id: string | null;
  question_text: string;
  answer_key: string | null;
  explanation: string | null;
  question_type: string;
  subject: string | null;
  level: string | null;
  learning_objective: string | null;
  skill: string | null;
  difficulty: string;
  tags: string[];
  source_type: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
};

export async function getQuestionBankItems(filters?: {
  courseId?: string;
  subject?: string;
  level?: string;
  difficulty?: string;
  status?: string;
  search?: string;
  tag?: string;
}): Promise<QuestionBankItem[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("question_bank_items")
    .select("*, courses(id, name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.subject) query = query.eq("subject", filters.subject);
  if (filters?.level) query = query.eq("level", filters.level);
  if (filters?.difficulty) query = query.eq("difficulty", filters.difficulty);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.eq("status", "active");
  if (filters?.tag) query = query.contains("tags", [filters.tag]);
  if (filters?.search)
    query = query.ilike("question_text", `%${filters.search}%`);

  const { data } = await query;
  return (data ?? []) as QuestionBankItem[];
}

export async function createQuestionBankItem(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const tagsRaw = (formData.get("tags") as string | null) ?? "";
  const tags = tagsRaw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  assertTextWithinLimit(formData.get("question_text") as string, DATA_LIMITS.questionText);
  assertTextWithinLimit((formData.get("explanation") as string) || null, DATA_LIMITS.questionExplanation);

  const { error } = await supabase.from("question_bank_items").insert({
    user_id: user.id,
    course_id: (formData.get("course_id") as string) || null,
    question_text: formData.get("question_text") as string,
    answer_key: (formData.get("answer_key") as string) || null,
    explanation: (formData.get("explanation") as string) || null,
    question_type: (formData.get("question_type") as string) || "open",
    subject: (formData.get("subject") as string) || null,
    level: (formData.get("level") as string) || null,
    learning_objective: (formData.get("learning_objective") as string) || null,
    skill: (formData.get("skill") as string) || null,
    difficulty: (formData.get("difficulty") as string) || "medium",
    tags,
    source_type: "manual",
  });

  if (error) {
    console.error("[QUESTION_BANK_CREATE_ERROR]", safeErrorInfo(error));
    return { error: "No se pudo crear la pregunta. Intenta nuevamente." };
  }

  revalidatePath("/app/banco-preguntas");
  return { success: true };
}

export async function updateQuestionBankItem(id: string, formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const tagsRaw = (formData.get("tags") as string | null) ?? "";
  const tags = tagsRaw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  assertTextWithinLimit(formData.get("question_text") as string, DATA_LIMITS.questionText);
  assertTextWithinLimit((formData.get("explanation") as string) || null, DATA_LIMITS.questionExplanation);

  const { error } = await supabase
    .from("question_bank_items")
    .update({
      course_id: (formData.get("course_id") as string) || null,
      question_text: formData.get("question_text") as string,
      answer_key: (formData.get("answer_key") as string) || null,
      explanation: (formData.get("explanation") as string) || null,
      question_type: (formData.get("question_type") as string) || "open",
      subject: (formData.get("subject") as string) || null,
      level: (formData.get("level") as string) || null,
      learning_objective: (formData.get("learning_objective") as string) || null,
      skill: (formData.get("skill") as string) || null,
      difficulty: (formData.get("difficulty") as string) || "medium",
      tags,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/banco-preguntas");
}

export async function archiveQuestionBankItem(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("question_bank_items")
    .update({ status: "archived" })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/banco-preguntas");
}

export async function deleteQuestionBankItem(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("question_bank_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/banco-preguntas");
}

async function generateQuestionBankItemsCore(input: {
  courseId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
  skill?: string | null;
  difficulty?: "easy" | "medium" | "hard";
  questionType?: string;
  count?: number;
  context?: string | null;
  creditMode?: "ahorro" | "standard" | "completo";
  idempotencyKey?: string;
}) {
  // PROFEA-955: el error pasa intacto para conservar su nombre y el aviso legal.
  await requireCurrentLegalAcceptance();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Multi-tenant relational isolation check
  if (input.courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("id")
      .eq("id", input.courseId)
      .eq("user_id", user.id)
      .single();

    if (!course) {
      throw new Error("El curso especificado no existe o no pertenece al usuario.");
    }
  }

  const count = Math.min(input.count ?? 3, 10);
  const difficulty = input.difficulty ?? "medium";
  const questionType = input.questionType ?? "open";
  const creditMode = input.creditMode ?? "standard";

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Respuestas y explicaciones breves. Prioriza lo esencial, omite detalles secundarios."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Desarrolla cada pregunta con detalle. Incluye variaciones o niveles de dificultad adicionales y explica el fundamento pedagógico de cada ítem."
      : "";

  const safetyPrep = prepareFreeTextPayloadForAi({
    subject: input.subject,
    level: input.level,
    learningObjective: input.learningObjective,
    skill: input.skill,
    context: input.context,
  });

  if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
    throw new Error(safetyPrep.teacherMessage ?? "Contenido no permitido por políticas de seguridad de datos.");
  }

  const sanitized = safetyPrep.sanitizedFields;

  const prompt = `Eres un asistente pedagógico de Profe A+. Tu tarea es generar ${count} pregunta(s) de evaluación para un docente.

Contexto:
- Asignatura: ${sanitized.subject ?? "no especificada"}
- Nivel/curso: ${sanitized.level ?? "no especificado"}
- Objetivo de aprendizaje (OA): ${sanitized.learningObjective ?? "no especificado"}
- Habilidad: ${sanitized.skill ?? "no especificada"}
- Dificultad: ${difficulty}
- Tipo de pregunta: ${questionType}
${sanitized.context ? `- Contexto adicional: ${sanitized.context}` : ""}

Instrucciones:
- Crea preguntas claras, evaluables y alineadas al OA indicado.
- Cada pregunta debe tener: texto de pregunta, respuesta esperada o pauta, y explicación pedagógica breve.
- Las preguntas deben ser editables por el docente.
- No incluir nombres de estudiantes ni datos sensibles.
- No reemplazar el criterio docente; son sugerencias.
- Para preguntas de opción múltiple, incluir 4 alternativas con la correcta indicada.
- Lenguaje apropiado para el nivel indicado.

Responde con un JSON válido siguiendo el esquema exacto.${modeSuffix}`;

  const { result } = await runWithAiCredits({
    userId: user.id,
    operationType: "generate_question_bank",
    legacyEventType: "generate_question_bank",
    mode: creditMode,
    idempotencyKey: input.idempotencyKey,
    metadata: {
      module: "Evaluaciones",
      section: "Banco de preguntas",
      action: "question_bank",
    },
    execute: async (usageCtx) => {
      const aiResult = await runAiOperation({
        operationKey: "question_bank.generate",
        usageContext: usageCtx,
        prompt: prompt,
        responseSchema: {
          type: "OBJECT",
          properties: {
            questions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  question_text: { type: "STRING" },
                  answer_key: { type: "STRING" },
                  explanation: { type: "STRING" },
                },
                required: ["question_text", "answer_key", "explanation"],
              },
            },
          },
          required: ["questions"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "question_bank",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      const parsed = parseAiObject(aiResult.text) as {
        questions?: Array<{
          question_text: string;
          answer_key: string;
          explanation: string;
        } | null>;
      };

      // Las preguntas sin enunciado se descartan; si no queda ninguna, la respuesta no sirve.
      const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .filter((q): q is NonNullable<typeof q> => isNonEmptyText(q?.question_text))
        .slice(0, count);
      if (questions.length === 0) throw new AiOutputError();

      const rows = questions.map((q) => ({
        user_id: user.id,
        course_id: input.courseId ?? null,
        question_text: q.question_text,
        answer_key: q.answer_key,
        explanation: q.explanation,
        question_type: questionType,
        subject: input.subject ?? null,
        level: input.level ?? null,
        learning_objective: input.learningObjective ?? null,
        skill: input.skill ?? null,
        difficulty,
        source_type: "ai" as const,
        tags: [] as string[],
      }));

      const { data: inserted, error: insertError } = await supabase
        .from("question_bank_items")
        .insert(rows)
        .select("id, question_text");

      if (insertError) throw new Error(insertError.message);

      return { inserted: inserted ?? [], count: inserted?.length ?? 0 };
    },
  });

  revalidatePath("/app/banco-preguntas");

  return result;
}

export async function generateQuestionBankItems(input: Parameters<typeof generateQuestionBankItemsCore>[0]) {
  try {
    return await generateQuestionBankItemsCore(input);
  } catch (err) {
    const message = toAiActionErrorMessage(err);
    if (message === null) {
      return { inserted: [], count: 0, error: AI_SESSION_EXPIRED_MESSAGE, code: AI_AUTH_REQUIRED_CODE };
    }
    return { inserted: [], count: 0, error: message };
  }
}
