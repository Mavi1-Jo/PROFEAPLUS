"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { runGuardedAiGateway as runAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import { DATA_LIMITS } from "@/lib/data-limits";
import { buildMemoryAiSafeContext } from "@/lib/ai-safety/memory-safe-context";
import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";

const _memoryDeps = {
  requireCurrentLegalAcceptance,
  createClient,
  assertWithinPlanLimit,
  runAiGateway,
  buildMemoryAiSafeContext,
  recordUsageEvent
};

export async function __setMemoryDeps(mocks: Partial<typeof _memoryDeps>) {
  Object.assign(_memoryDeps, mocks);
}

export async function generateStudentMemory(studentId: string, courseId: string, history: Record<string, unknown>) {
  await _memoryDeps.requireCurrentLegalAcceptance();
  
  const supabase = await _memoryDeps.createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  if (!studentId || !courseId || !history) {
    throw new Error("Faltan parámetros requeridos (studentId, courseId, history).");
  }

  const canGenerate = await _memoryDeps.assertWithinPlanLimit(user.id, "generate_memory", 1);
  if (!canGenerate) {
    throw new Error("Has alcanzado el límite de tu plan este mes.");
  }

  // Fetch course info
  const { data: course } = await supabase
    .from("courses")
    .select("name, level")
    .eq("id", courseId)
    .single();

  // Fetch student info
  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name, notes")
    .eq("id", studentId)
    .single();

  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  const styleTone = (styleProfile?.style_summary as { tone?: string } | null)?.tone ?? "profesional y empático";

  const { safePromptContext } = _memoryDeps.buildMemoryAiSafeContext({
    studentFirstName: student?.first_name || "",
    studentLastName: student?.last_name || "",
    studentId,
    courseName: course?.name || "No especificado",
    studentNotes: student?.notes || "Ninguna.",
    history,
    styleTone
  });

  const response = await _memoryDeps.runAiGateway({
        userId: user.id,
        persistMetrics: true,
    operation: "memory_generate",
    prompt: safePromptContext,
    temperature: 0.7,
    responseSchema: {
      type: "OBJECT",
      properties: {
        strengths: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Fortalezas identificadas basadas en la evidencia del historial"
        },
        improvements: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Áreas que necesitan trabajo o mejora"
        },
        evolution: {
          type: "STRING",
          description: "Párrafo resumen empático y profesional de la evolución general del alumno"
        },
        action_plan: {
          type: "STRING",
          description: "Plan de acción o sugerencia concreta para el profesor"
        }
      },
      required: ["strengths", "improvements", "evolution", "action_plan"]
    },
    safetyMetadata: {
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true
    }
  });

  const memoryText = response.text;
  if (!memoryText) {
    throw new Error("Empty response from AI");
  }

  const parsedMemory = JSON.parse(memoryText);

  await _memoryDeps.recordUsageEvent(user.id, "generate_memory", 1, { model: "gemini-2.5-flash", student_id: studentId });

  return parsedMemory;
}

export async function getStudentHistory(studentId: string) {
  const supabase = await createClient();

  const msgsReq = await supabase
    .from("messages")
    .select("*")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  return {
    documents: [],
    assessments: [],
    messages: msgsReq.data || [],
  };
}

export async function getStudentMemory(studentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_memories")
    .select("*")
    .eq("student_id", studentId)
    .single();

  if (error && error.code !== "PGRST116") {
    // PGRST116 = no rows returned
    console.error("Error fetching memory:", error.message);
  }

  return data; // will return null if PGRST116
}

export async function saveStudentMemory(studentId: string, contentJson: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const serialized = JSON.stringify(contentJson);
  const safeContentJson: Record<string, unknown> =
    serialized.length <= DATA_LIMITS.studentMemoryJson
      ? contentJson
      : {
          _truncated: true,
          _originalSize: serialized.length,
          storageLimits: { applied: true, reason: "student_memory_json_compacted" },
        };

  const { error } = await supabase
    .from("student_memories")
    .upsert(
      {
        user_id: user.id,
        student_id: studentId,
        content_json: safeContentJson,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "student_id" }
    );

  if (error) throw new Error(error.message);

  revalidatePath("/app/cursos", "layout");
  return { success: true };
}
