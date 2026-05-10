"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { GoogleGenAI, Type } from "@google/genai";
import { assertWithinPlanLimit, recordUsageEvent } from "@/lib/usage";
import { DATA_LIMITS } from "@/lib/data-limits";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generateStudentMemory(studentId: string, courseId: string, history: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  if (!studentId || !courseId || !history) {
    throw new Error("Faltan parámetros requeridos (studentId, courseId, history).");
  }

  const canGenerate = await assertWithinPlanLimit(user.id, "generate_memory", 1);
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

  const prompt = `Eres un asistente experto en seguimiento pedagógico. Tu tarea es generar una "Memoria Pedagógica" o resumen evolutivo de un alumno, basándote en su historial de interacciones, informes, rúbricas y comunicaciones.

DATOS DEL ALUMNO:
- Nombre: ${student?.first_name || ""} ${student?.last_name || ""}
- Curso: ${course?.name || "No especificado"}
- Notas iniciales del profesor: ${student?.notes || "Ninguna."}

HISTORIAL (Interacciones, documentos, notas pasadas):
${JSON.stringify(history, null, 2)}

INSTRUCCIONES:
Analiza el historial completo del alumno y genera un resumen evolutivo. Identifica fortalezas reales (basadas en la evidencia), áreas que necesitan trabajo o mejora, cómo ha sido su evolución general, y recomienda un plan de acción para el profesor. Si el historial está vacío o hay poca información, deduce fortalezas iniciales de las notas del profesor o entrega recomendaciones genéricas para el primer semestre.

Debes responder usando el esquema JSON proporcionado.`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      { role: "user", parts: [{ text: prompt }] }
    ],
    config: {
      temperature: 0.7,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Fortalezas identificadas basadas en la evidencia del historial"
          },
          improvements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Áreas que necesitan trabajo o mejora"
          },
          evolution: {
            type: Type.STRING,
            description: "Párrafo resumen empático y profesional de la evolución general del alumno"
          },
          action_plan: {
            type: Type.STRING,
            description: "Plan de acción o sugerencia concreta para el profesor"
          }
        },
        required: ["strengths", "improvements", "evolution", "action_plan"]
      }
    },
  });

  const memoryText = response.text;
  if (!memoryText) {
    throw new Error("Empty response from AI");
  }

  const parsedMemory = JSON.parse(memoryText);

  await recordUsageEvent(user.id, "generate_memory", 1, { model: "gemini-2.5-flash", student_id: studentId });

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
