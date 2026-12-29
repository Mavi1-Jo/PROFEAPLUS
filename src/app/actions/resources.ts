"use server";
import { parseAiObject, requireAiText } from "@/lib/ai/output-validation";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

import { createClient } from "@/lib/supabase/server";
import { requireCurrentLegalAcceptance, isLegalAcceptanceRequiredError } from "@/lib/legal/server-legal-guard";
import { revalidatePath } from "next/cache";
import { runAiOperation } from "@/lib/ai-orchestration";
import { runWithAiCredits } from "@/lib/ai-credit-guard";
import { assertTextWithinLimit, DATA_LIMITS } from "@/lib/data-limits";
import { prepareFreeTextPayloadForAi } from "@/lib/ai-safety/data-safety-check";
import { toAiActionErrorMessage, AI_AUTH_REQUIRED_CODE, AI_SESSION_EXPIRED_MESSAGE } from "@/lib/ai/action-error";

export type TeachingResource = {
  id: string;
  user_id: string;
  course_id: string | null;
  student_id: string | null;
  title: string;
  description: string | null;
  resource_type: string;
  subject: string | null;
  level: string | null;
  learning_objective: string | null;
  content_text: string | null;
  url: string | null;
  tags: string[];
  source_type: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
  students?: { id: string; first_name: string; last_name: string | null } | null;
};

export async function getTeachingResources(filters?: {
  courseId?: string;
  studentId?: string;
  subject?: string;
  level?: string;
  resourceType?: string;
  status?: string;
  search?: string;
  tag?: string;
}): Promise<TeachingResource[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("teaching_resources")
    .select("*, courses(id, name), students(id, first_name, last_name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.subject) query = query.eq("subject", filters.subject);
  if (filters?.level) query = query.eq("level", filters.level);
  if (filters?.resourceType) query = query.eq("resource_type", filters.resourceType);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.eq("status", "active");
  if (filters?.tag) query = query.contains("tags", [filters.tag]);
  if (filters?.search) query = query.ilike("title", `%${filters.search}%`);

  const { data } = await query;
  return (data ?? []) as TeachingResource[];
}

export async function createTeachingResource(formData: FormData) {
    try {
    await requireCurrentLegalAcceptance();
  } catch (error) {
    if (isLegalAcceptanceRequiredError(error)) {
      return { error: (error as Error).message };
    }
    throw error;
  }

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
  assertTextWithinLimit((formData.get("content_text") as string) || null, DATA_LIMITS.resourceContentText);

  const { error } = await supabase.from("teaching_resources").insert({
    user_id: user.id,
    course_id: (formData.get("course_id") as string) || null,
    student_id: (formData.get("student_id") as string) || null,
    title: formData.get("title") as string,
    description: (formData.get("description") as string) || null,
    resource_type: (formData.get("resource_type") as string) || "activity",
    subject: (formData.get("subject") as string) || null,
    level: (formData.get("level") as string) || null,
    learning_objective: (formData.get("learning_objective") as string) || null,
    content_text: (formData.get("content_text") as string) || null,
    url: (formData.get("url") as string) || null,
    tags,
    source_type: "manual",
  });

  if (error) {
    console.error("[RESOURCES_CREATE_ERROR]", safeErrorInfo(error));
    return { error: "No se pudo crear el recurso. Intenta nuevamente." };
  }

  revalidatePath("/app/recursos");
  return { success: true };
}

export async function updateTeachingResource(id: string, formData: FormData) {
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
  assertTextWithinLimit((formData.get("content_text") as string) || null, DATA_LIMITS.resourceContentText);

  const { error } = await supabase
    .from("teaching_resources")
    .update({
      course_id: (formData.get("course_id") as string) || null,
      student_id: (formData.get("student_id") as string) || null,
      title: formData.get("title") as string,
      description: (formData.get("description") as string) || null,
      resource_type: (formData.get("resource_type") as string) || "activity",
      subject: (formData.get("subject") as string) || null,
      level: (formData.get("level") as string) || null,
      learning_objective: (formData.get("learning_objective") as string) || null,
      content_text: (formData.get("content_text") as string) || null,
      url: (formData.get("url") as string) || null,
      tags,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/recursos");
}

export async function archiveTeachingResource(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("teaching_resources")
    .update({ status: "archived" })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/recursos");
}

export async function deleteTeachingResource(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("teaching_resources")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/recursos");
}

async function generateTeachingResourceCore(input: {
  courseId?: string | null;
  studentId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
  resourceType?: string;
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

  // PROFEA-283: el nivel escrito manda; si no hay, se usa el del curso elegido.
  let level = input.level ?? null;

  // Multi-tenant relational isolation check
  if (input.courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("id, level")
      .eq("id", input.courseId)
      .eq("user_id", user.id)
      .single();

    if (!course) {
      throw new Error("El curso especificado no existe o no pertenece al usuario.");
    }
    level = level || (course as { level?: string | null }).level || null;
  }

  const resourceType = input.resourceType ?? "activity";
  const isGuideLikeResource = resourceType === "guide" || resourceType === "worksheet";
  const operationType = isGuideLikeResource
    ? "generate_teaching_resource_guide"
    : "generate_teaching_resource_simple";
  const creditMode = input.creditMode ?? "standard";

  const typeLabels: Record<string, string> = {
    activity: "actividad en clase",
    worksheet: "guía de trabajo",
    reading: "texto de lectura",
    video: "descripción de video educativo",
    link: "recurso en línea",
    strategy: "estrategia pedagógica",
    guide: "guía docente",
    other: "recurso pedagógico",
  };

  const modeSuffix =
    creditMode === "ahorro"
      ? "\n\nMODO AHORRO: Sé conciso. Entrega lo esencial, omite ejemplos secundarios y reduce la extensión al mínimo funcional."
      : creditMode === "completo"
      ? "\n\nMODO COMPLETO: Desarrolla el recurso con detalle. Incluye objetivos, instrucciones paso a paso, ejemplos de uso, variaciones y notas pedagógicas adicionales."
      : "";

  const safetyPrep = prepareFreeTextPayloadForAi({
    subject: input.subject,
    level,
    learningObjective: input.learningObjective,
    context: input.context,
  });

  if (safetyPrep.shouldBlock || !safetyPrep.safetyMetadata) {
    throw new Error(safetyPrep.teacherMessage ?? "Contenido no permitido por políticas de seguridad de datos.");
  }

  const sanitized = safetyPrep.sanitizedFields;

  // PROFEA-283: no se inventa cobertura curricular.
  const objectiveRules = sanitized.learningObjective
    ? `- Crea un recurso práctico, útil y alineado al OA indicado.
- No presentes como texto oficial del currículum nada que el docente no haya escrito.
- Si el docente escribió solo un código de OA, usa el tema que corresponde a ese código en la asignatura y nivel, y dilo al comienzo del recurso como "Tema supuesto para el código (verifica que corresponda)".`
    : `- Crea un recurso práctico y útil para la asignatura.
- No se indicó objetivo de aprendizaje: no inventes códigos OA ni textos oficiales del currículum. Si propones una meta de clase, llámala "Objetivo propuesto (por confirmar)".`;

  const prompt = `Eres un asistente pedagógico de Profe A+. Tu tarea es crear un recurso pedagógico del tipo "${typeLabels[resourceType] ?? resourceType}" para un docente.

Contexto:
- Asignatura: ${sanitized.subject ?? "no especificada"}
- Nivel/curso: ${sanitized.level ?? "no especificado"}
- Objetivo de aprendizaje (OA): ${sanitized.learningObjective ?? "no especificado"}
- Tipo de recurso: ${typeLabels[resourceType] ?? resourceType}
${sanitized.context ? `- Contexto adicional: ${sanitized.context}` : ""}

Instrucciones:
${objectiveRules}
- El recurso debe ser editable por el docente.
- Sin nombres de estudiantes ni datos sensibles.
- Sin diagnósticos clínicos ni psicológicos.
- No enviar a estudiantes automáticamente; es un borrador.
- El contenido debe ser directamente utilizable en clase.
- Lenguaje apropiado para docentes de nivel básico/medio.

Responde con un JSON válido siguiendo el esquema exacto.${modeSuffix}`;

  const { result: inserted } = await runWithAiCredits({
    userId: user.id,
    operationType,
    legacyEventType: "generate_teaching_resource",
    mode: creditMode,
    idempotencyKey: input.idempotencyKey,
    metadata: {
      module: "Materiales",
      section: "Recursos pedagógicos",
      action: "teaching_resource",
    },
    execute: async (usageCtx) => {
      const aiResult = await runAiOperation({
        operationKey: "resources.generate",
        usageContext: usageCtx,
        prompt: prompt,
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            description: { type: "STRING" },
            content_text: { type: "STRING" },
            tags: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["title", "description", "content_text", "tags"],
        },
        safeContext: {
          kind: "ai_safe_context",
          safetyVersion: "1.0",
          sourceModule: "resources",
          teacherReviewRequired: true,
          summary: prompt,
        },
        metadata: {
          userId: user.id,
          persistMetrics: true,
        },
      });

      const output = parseAiObject(aiResult.text);
      requireAiText(output, "title", "content_text");
      const parsed = output as {
        title: string;
        description: string;
        content_text: string;
        tags: string[];
      };

      const { data: saved, error: insertError } = await supabase
        .from("teaching_resources")
        .insert({
          user_id: user.id,
          course_id: input.courseId ?? null,
          student_id: input.studentId ?? null,
          title: parsed.title,
          description: parsed.description,
          content_text: parsed.content_text,
          resource_type: resourceType,
          subject: input.subject ?? null,
          level,
          learning_objective: input.learningObjective ?? null,
          tags: (parsed.tags ?? []).slice(0, 8),
          source_type: "ai",
        })
        .select("id, title")
        .single();

      if (insertError) throw new Error(insertError.message);

      return saved;
    },
  });

  revalidatePath("/app/recursos");

  return { resource: inserted };
}

export async function generateTeachingResource(input: Parameters<typeof generateTeachingResourceCore>[0]) {
  try {
    return await generateTeachingResourceCore(input);
  } catch (err) {
    const message = toAiActionErrorMessage(err);
    if (message === null) {
      return { resource: null, error: AI_SESSION_EXPIRED_MESSAGE, code: AI_AUTH_REQUIRED_CODE };
    }
    return { resource: null, error: message };
  }
}
