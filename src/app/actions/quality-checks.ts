"use server";

import { AiOutputError, requireAiObject, requireAiText } from "@/lib/ai/output-validation";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { assertTextWithinLimit, compactArray, limitTextWithInfo, buildLimitNoticeMetadata, mergeLimitNotices, DATA_LIMITS } from "@/lib/data-limits";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { prepareFreeTextPayloadForAi } from "@/lib/ai-safety/data-safety-check";

export type QualityCheckFinding = {
  category: string;
  severity: "low" | "medium" | "high";
  issue: string;
  recommendation: string;
};

export type QualityCheckSuggestion = {
  action: string;
  reason: string;
};

export type QualityCheckItem = {
  passed: boolean;
  note: string;
};

export type QualityCheck = {
  id: string;
  user_id: string;
  source_type: string;
  source_id: string | null;
  course_id: string | null;
  student_id: string | null;
  title: string;
  original_text: string;
  improved_text: string | null;
  context_text: string | null;
  overall_score: number | null;
  risk_level: "low" | "medium" | "high";
  status: "draft" | "reviewed" | "applied" | "archived";
  findings: QualityCheckFinding[];
  suggestions: QualityCheckSuggestion[];
  checklist: Record<string, QualityCheckItem>;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
  students?: { id: string; first_name: string; last_name: string | null } | null;
};

const VALID_STATUS = ["draft", "reviewed", "applied", "archived"] as const;

// ─── getQualityChecks ─────────────────────────────────────────────────────────

export async function getQualityChecks(filters?: {
  sourceType?: string;
  courseId?: string;
  studentId?: string;
  riskLevel?: string;
  status?: string;
}): Promise<QualityCheck[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("quality_checks")
    .select("*, courses(id, name), students(id, first_name, last_name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.sourceType) query = query.eq("source_type", filters.sourceType);
  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.riskLevel) query = query.eq("risk_level", filters.riskLevel);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.neq("status", "archived");

  const { data } = await query;
  return (data ?? []) as unknown as QualityCheck[];
}

// ─── runQualityCheck ──────────────────────────────────────────────────────────

export async function runQualityCheck(input: {
  title: string;
  originalText: string;
  contextText?: string | null;
  sourceType?: string;
  sourceId?: string | null;
  courseId?: string | null;
  studentId?: string | null;
  idempotencyKey?: string;
}) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      throw new Error((error as Error).message);
    }
    throw error;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  if (!input.title?.trim()) throw new Error("El título es obligatorio");
  if (!input.originalText?.trim() || input.originalText.trim().length < 20) {
    throw new Error("El texto debe tener al menos 20 caracteres");
  }
  assertTextWithinLimit(input.originalText, DATA_LIMITS.qualityCheckOriginalText);
  assertTextWithinLimit(input.contextText, DATA_LIMITS.qualityCheckContextText);

  const safetyPrep = prepareFreeTextPayloadForAi({
    originalText: input.originalText,
    contextText: input.contextText,
  });

  if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
    throw new Error(safetyPrep.teacherMessage ?? "Contenido no permitido por políticas de seguridad de datos.");
  }

  const sanitized = safetyPrep.sanitizedFields;

  const prompt = `Eres un revisor pedagógico experto de Profe A+. Tu tarea es analizar un texto educativo producido por un docente y entregar una revisión constructiva, sin reemplazar el criterio docente.

TEXTO A REVISAR:
"""
${sanitized.originalText}
"""
${sanitized.contextText ? `\nCONTEXTO ADICIONAL:\n${sanitized.contextText}` : ""}

Evalúa el texto según estos criterios de Profe A+:
1. CLARIDAD: ¿El mensaje es comprensible y directo?
2. EMPATÍA: ¿El tono es cálido y considera el contexto familiar/escolar?
3. TONO PROFESIONAL: ¿Es apropiado para comunicación escolar?
4. PRIVACIDAD: ¿Evita exponer datos sensibles o identificadores de estudiantes?
5. INCLUSIÓN: ¿Evita estigmatizar, excluir o generalizar negativamente?
6. NO DIAGNÓSTICO: ¿Evita diagnósticos clínicos, psicológicos o médicos?
7. COHERENCIA PEDAGÓGICA: ¿Tiene sentido en el contexto educativo?
8. ACCIONES CONCRETAS: ¿Propone pasos claros y realizables?

REGLAS ESTRICTAS:
- No reemplaces el criterio del docente.
- No inventes información que no esté en el texto.
- No diagnostiques estudiantes.
- No uses lenguaje condescendiente.
- La versión mejorada debe ser editable y cercana al original.
- overall_score entre 1.0 y 5.0 (5.0 = excelente).
- risk_level: "low" si score ≥ 4.0, "medium" si ≥ 2.5, "high" si < 2.5.
- Lenguaje pedagógico profesional.

Responde con JSON válido según el esquema exacto.`;

  const { result: inserted } = await runWithAiCredits({
    userId: user.id,
    operationType: "run_quality_check",
    legacyEventType: "run_quality_check",
    mode: "standard",
    idempotencyKey: input.idempotencyKey,
    metadata: {
      module: "Comunicaciones",
      section: "Revisor pedagógico",
      action: "quality_check",
    },
    execute: async (usageCtx) => {
      // Step 1: call AI
      const aiResult = await runAiOperation({
        operationKey: "quality_checks.run",
        usageContext: usageCtx,
        prompt: prompt,
        responseSchema: {
          type: "OBJECT",
          properties: {
            overall_score: { type: "NUMBER" },
            risk_level: { type: "STRING" },
            findings: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  category: { type: "STRING" },
                  severity: { type: "STRING" },
                  issue: { type: "STRING" },
                  recommendation: { type: "STRING" },
                },
                required: ["category", "severity", "issue", "recommendation"],
              },
            },
            suggestions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  action: { type: "STRING" },
                  reason: { type: "STRING" },
                },
                required: ["action", "reason"],
              },
            },
            checklist: {
              type: "OBJECT",
              properties: {
                clarity: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                empathy: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                privacy: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                inclusion: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                non_diagnostic: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                pedagogical_alignment: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
                actionable: {
                  type: "OBJECT",
                  properties: { passed: { type: "BOOLEAN" }, note: { type: "STRING" } },
                  required: ["passed", "note"],
                },
              },
              required: [
                "clarity",
                "empathy",
                "privacy",
                "inclusion",
                "non_diagnostic",
                "pedagogical_alignment",
                "actionable",
              ],
            },
            improved_text: { type: "STRING" },
          },
          required: [
            "overall_score",
            "risk_level",
            "findings",
            "suggestions",
            "checklist",
            "improved_text"
          ],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "quality_checks",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      // Step 2: parse and validate
      // Un texto que no es JSON sigue fallando con su propio error; aquí se rechaza además lo incompleto.
      const output = requireAiObject(JSON.parse(aiResult.text ?? "{}"));
      requireAiText(output, "improved_text");
      if (!Number.isFinite(Number(output.overall_score ?? NaN))) throw new AiOutputError();
      const parsed = output as unknown as {
        overall_score: number;
        risk_level: string;
        findings: QualityCheckFinding[];
        suggestions: QualityCheckSuggestion[];
        checklist: Record<string, QualityCheckItem>;
        improved_text: string;
      };

      const validRiskLevels = ["low", "medium", "high"];
      const riskLevel = validRiskLevels.includes(parsed.risk_level) ? parsed.risk_level : "medium";
      const improvedInfo = limitTextWithInfo(parsed.improved_text, DATA_LIMITS.qualityCheckImprovedText);

      // Step 3: persist — failure here triggers refund via the helper
      const { data: saved, error: insertError } = await supabase
        .from("quality_checks")
        .insert({
          user_id: user.id,
          source_type: input.sourceType ?? "custom",
          source_id: input.sourceId ?? null,
          course_id: input.courseId ?? null,
          student_id: input.studentId ?? null,
          title: input.title,
          original_text: input.originalText,
          context_text: input.contextText ?? null,
          improved_text: improvedInfo.value,
          overall_score: parsed.overall_score,
          risk_level: riskLevel,
          findings: compactArray(parsed.findings ?? [], DATA_LIMITS.qualityCheckFindingsCount),
          suggestions: compactArray(parsed.suggestions ?? [], DATA_LIMITS.qualityCheckSuggestionsCount),
          checklist: parsed.checklist ?? {},
          status: "draft",
          metadata: mergeLimitNotices(null, [buildLimitNoticeMetadata(improvedInfo, "improved_text")]),
        })
        .select("id, title, overall_score, risk_level")
        .single();

      if (insertError) throw new Error(insertError.message);
      return saved;
    },
  });

  revalidatePath("/app/revision-pedagogica");

  return { check: inserted };
}

// ─── createManualQualityCheck ─────────────────────────────────────────────────

export async function createManualQualityCheck(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  return runQualityCheck({
    title: formData.get("title") as string,
    originalText: formData.get("original_text") as string,
    contextText: (formData.get("context_text") as string) || null,
    sourceType: (formData.get("source_type") as string) || "custom",
    sourceId: null,
    courseId: (formData.get("course_id") as string) || null,
    studentId: null,
    idempotencyKey: (formData.get("idempotency_key") as string) || undefined,
  });
}

// ─── updateQualityCheckStatus ─────────────────────────────────────────────────

export async function updateQualityCheckStatus(id: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  if (!(VALID_STATUS as readonly string[]).includes(status)) {
    throw new Error("Estado inválido");
  }

  const { error } = await supabase
    .from("quality_checks")
    .update({ status })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/revision-pedagogica");
}

// ─── deleteQualityCheck ───────────────────────────────────────────────────────

export async function deleteQualityCheck(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("quality_checks")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/revision-pedagogica");
}

// ─── runQualityCheckForSource ─────────────────────────────────────────────────

export async function runQualityCheckForSource(input: {
  sourceType: "message" | "reinforcement" | "resource" | "question" | "report" | "weekly_summary";
  sourceId: string;
  idempotencyKey?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  let title = "";
  let originalText = "";
  let contextText = "";

  switch (input.sourceType) {
    case "reinforcement": {
      const { data, error } = await supabase
        .from("reinforcement_suggestions")
        .select("title, summary, ai_narrative, subject, level, learning_objective")
        .eq("id", input.sourceId)
        .eq("user_id", user.id)
        .single();
      if (error || !data) throw new Error("Sugerencia de reforzamiento no encontrada");
      const r = data as {
        title: string;
        summary: string;
        ai_narrative: string | null;
        subject: string | null;
        level: string | null;
        learning_objective: string | null;
      };
      title = `Revisión: ${r.title}`;
      originalText = [r.summary, r.ai_narrative].filter(Boolean).join("\n\n");
      contextText = [
        r.subject ? `Asignatura: ${r.subject}` : null,
        r.level ? `Nivel: ${r.level}` : null,
        r.learning_objective ? `OA: ${r.learning_objective}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      break;
    }

    case "resource": {
      const { data, error } = await supabase
        .from("teaching_resources")
        .select("title, description, content_text, subject, level, learning_objective")
        .eq("id", input.sourceId)
        .eq("user_id", user.id)
        .single();
      if (error || !data) throw new Error("Recurso pedagógico no encontrado");
      const r = data as {
        title: string;
        description: string | null;
        content_text: string | null;
        subject: string | null;
        level: string | null;
        learning_objective: string | null;
      };
      title = `Revisión: ${r.title}`;
      originalText = [r.description, r.content_text].filter(Boolean).join("\n\n");
      if (!originalText.trim()) throw new Error("El recurso no tiene contenido suficiente para revisar");
      contextText = [
        r.subject ? `Asignatura: ${r.subject}` : null,
        r.level ? `Nivel: ${r.level}` : null,
        r.learning_objective ? `OA: ${r.learning_objective}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      break;
    }

    case "question": {
      const { data, error } = await supabase
        .from("question_bank_items")
        .select("question_text, answer_key, explanation, subject, level, learning_objective")
        .eq("id", input.sourceId)
        .eq("user_id", user.id)
        .single();
      if (error || !data) throw new Error("Pregunta no encontrada");
      const q = data as {
        question_text: string;
        answer_key: string | null;
        explanation: string | null;
        subject: string | null;
        level: string | null;
        learning_objective: string | null;
      };
      title = `Revisión pregunta`;
      originalText = [
        q.question_text,
        q.answer_key ? `Pauta: ${q.answer_key}` : null,
        q.explanation ? `Explicación: ${q.explanation}` : null,
      ]
        .filter(Boolean)
        .join("\n\n");
      contextText = [
        q.subject ? `Asignatura: ${q.subject}` : null,
        q.level ? `Nivel: ${q.level}` : null,
        q.learning_objective ? `OA: ${q.learning_objective}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      break;
    }

    case "message": {
      const { data, error } = await supabase
        .from("messages")
        .select("output_text, message_type, tone")
        .eq("id", input.sourceId)
        .eq("user_id", user.id)
        .single();
      if (error || !data) throw new Error("Mensaje no encontrado");
      const m = data as { output_text: string; message_type: string; tone: string };
      title = `Revisión comunicación`;
      originalText = m.output_text;
      contextText = `Tipo: ${m.message_type} · Tono: ${m.tone}`;
      break;
    }

    case "weekly_summary": {
      const { data, error } = await supabase
        .from("weekly_summaries")
        .select("summary_text, narrative_text")
        .eq("id", input.sourceId)
        .eq("user_id", user.id)
        .single();
      if (error || !data) throw new Error("Resumen semanal no encontrado");
      const ws = data as { summary_text: string | null; narrative_text: string | null };
      title = `Revisión resumen semanal`;
      originalText = [ws.summary_text, ws.narrative_text].filter(Boolean).join("\n\n");
      if (!originalText.trim()) throw new Error("El resumen no tiene contenido suficiente para revisar");
      break;
    }

    case "report":
      throw new Error("La revisión de informes aún no está soportada en esta versión");

    default:
      throw new Error("Tipo de fuente no soportado");
  }

  if (!originalText.trim() || originalText.trim().length < 20) {
    throw new Error("El texto es demasiado corto para revisar");
  }

  return runQualityCheck({
    title,
    originalText,
    contextText: contextText || null,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    idempotencyKey: input.idempotencyKey,
  });
}
