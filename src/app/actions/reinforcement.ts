"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { GoogleGenAI, Type } from "@google/genai";
import { assertWithinPlanLimit } from "@/lib/usage";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export type ReinforcementSuggestion = {
  id: string;
  user_id: string;
  course_id: string | null;
  student_id: string | null;
  evaluation_id: string | null;
  alert_id: string | null;
  teacher_task_id: string | null;
  title: string;
  summary: string;
  subject: string | null;
  level: string | null;
  learning_objective: string | null;
  evidence_json: Record<string, unknown>;
  suggested_actions: unknown[];
  recommended_question_ids: string[];
  recommended_resource_ids: string[];
  teacher_notes: string | null;
  ai_narrative: string | null;
  source_type: string;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  courses?: { id: string; name: string } | null;
  students?: { id: string; first_name: string; last_name: string | null } | null;
  evaluations?: { id: string; title: string } | null;
};

export async function getReinforcementSuggestions(filters?: {
  courseId?: string;
  studentId?: string;
  evaluationId?: string;
  subject?: string;
  status?: string;
}): Promise<ReinforcementSuggestion[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  let query = supabase
    .from("reinforcement_suggestions")
    .select(
      "*, courses(id, name), students(id, first_name, last_name), evaluations(id, title)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (filters?.courseId) query = query.eq("course_id", filters.courseId);
  if (filters?.studentId) query = query.eq("student_id", filters.studentId);
  if (filters?.evaluationId) query = query.eq("evaluation_id", filters.evaluationId);
  if (filters?.subject) query = query.eq("subject", filters.subject);
  if (filters?.status) query = query.eq("status", filters.status);
  else query = query.neq("status", "archived");

  const { data } = await query;
  return (data ?? []) as ReinforcementSuggestion[];
}

export async function getReinforcementEvidence(studentId?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { alerts: [], tasks: [], gradebook: [] };

  const [alertsRes, tasksRes, gradebookRes] = await Promise.all([
    supabase
      .from("alerts")
      .select("id, alert_type, severity, status, title, description, created_at")
      .eq("user_id", user.id)
      .eq("status", "open")
      .eq(studentId ? "student_id" : "user_id", studentId ?? user.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("teacher_tasks")
      .select("id, title, priority, status, due_date, created_at")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .eq(studentId ? "student_id" : "user_id", studentId ?? user.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("gradebook_entries")
      .select(
        "id, grade_numeric, grade_text, status, created_at, evaluations:evaluation_id(id, title)"
      )
      .eq("user_id", user.id)
      .eq(studentId ? "student_id" : "user_id", studentId ?? user.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return {
    alerts: alertsRes.data ?? [],
    tasks: tasksRes.data ?? [],
    gradebook: gradebookRes.data ?? [],
  };
}

export async function createManualReinforcementSuggestion(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("reinforcement_suggestions").insert({
    user_id: user.id,
    course_id: (formData.get("course_id") as string) || null,
    student_id: (formData.get("student_id") as string) || null,
    evaluation_id: (formData.get("evaluation_id") as string) || null,
    title: formData.get("title") as string,
    summary: formData.get("summary") as string,
    subject: (formData.get("subject") as string) || null,
    level: (formData.get("level") as string) || null,
    learning_objective: (formData.get("learning_objective") as string) || null,
    teacher_notes: (formData.get("teacher_notes") as string) || null,
    source_type: "manual",
    status: "draft",
  });

  if (error) return { error: error.message };

  revalidatePath("/app/reforzamiento");
  return { success: true };
}

export async function generateReinforcementSuggestion(input: {
  studentId?: string | null;
  courseId?: string | null;
  evaluationId?: string | null;
  alertId?: string | null;
  subject?: string | null;
  level?: string | null;
  learningObjective?: string | null;
  evidenceContext?: string | null;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await assertWithinPlanLimit(user.id, "generate_reinforcement", 1);

  const prompt = `Eres un asistente pedagógico de PROFEA. Tu tarea es generar una sugerencia de reforzamiento personalizada para un docente chileno.

Contexto del estudiante:
- Asignatura: ${input.subject ?? "no especificada"}
- Nivel/curso: ${input.level ?? "no especificado"}
- Objetivo de aprendizaje (OA): ${input.learningObjective ?? "no especificado"}
${input.evidenceContext ? `- Evidencia adicional: ${input.evidenceContext}` : ""}

Instrucciones:
- Propón un plan de reforzamiento concreto y realizable.
- Incluye un título descriptivo y un resumen claro.
- Propón entre 2 y 4 acciones específicas (qué debe hacer el docente o el estudiante).
- El lenguaje debe ser apropiado para docentes chilenos de educación básica/media.
- Sin diagnósticos clínicos ni psicológicos.
- Sin nombres de estudiantes.
- El output es un borrador editable por el docente.

Responde con un JSON válido siguiendo el esquema exacto.`;

  const result = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          ai_narrative: { type: Type.STRING },
          suggested_actions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                action: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ["action", "description"],
            },
          },
        },
        required: ["title", "summary", "ai_narrative", "suggested_actions"],
      },
    },
  });

  const parsed = JSON.parse(result.text ?? "{}") as {
    title: string;
    summary: string;
    ai_narrative: string;
    suggested_actions: Array<{ action: string; description: string }>;
  };

  const { data: inserted, error } = await supabase
    .from("reinforcement_suggestions")
    .insert({
      user_id: user.id,
      course_id: input.courseId ?? null,
      student_id: input.studentId ?? null,
      evaluation_id: input.evaluationId ?? null,
      alert_id: input.alertId ?? null,
      title: parsed.title,
      summary: parsed.summary,
      ai_narrative: parsed.ai_narrative,
      suggested_actions: parsed.suggested_actions ?? [],
      subject: input.subject ?? null,
      level: input.level ?? null,
      learning_objective: input.learningObjective ?? null,
      source_type: "ai",
      status: "draft",
    })
    .select("id, title")
    .single();

  if (error) throw new Error(error.message);

  await supabase.from("usage_events").insert({
    user_id: user.id,
    event_type: "generate_reinforcement",
    count: 1,
  });

  revalidatePath("/app/reforzamiento");

  return { suggestion: inserted };
}

export async function updateReinforcementSuggestionStatus(id: string, status: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const valid = ["draft", "reviewed", "applied", "archived"];
  if (!valid.includes(status)) throw new Error("Estado inválido");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .update({ status })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}

export async function updateReinforcementTeacherNotes(id: string, notes: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .update({ teacher_notes: notes })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}

export async function deleteReinforcementSuggestion(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("reinforcement_suggestions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/reforzamiento");
}
