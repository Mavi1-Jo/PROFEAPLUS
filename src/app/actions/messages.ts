"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { GoogleGenAI, Type } from "@google/genai";
import { assertWithinPlanLimit } from "@/lib/usage";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generateMessage(params: {
  courseId: string | null;
  studentId: string | null;
  messageType: string;
  tone: string;
  context: string | null;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  const { courseId, studentId, messageType, tone, context } = params;

  if (!messageType || !tone) {
    throw new Error("Se requiere un motivo y tono para el mensaje.");
  }

  const canGenerate = await assertWithinPlanLimit(user.id, "generate_message", 1);
  if (!canGenerate) {
    throw new Error("Has alcanzado el límite de tu plan este mes.");
  }

  // Fetch teacher's style profile for tone consistency
  const { data: styleProfile } = await supabase
    .from("style_profiles")
    .select("style_summary")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  // Fetch course info if provided
  let courseInfo = "";
  if (courseId) {
    const { data: course } = await supabase
      .from("courses")
      .select("name, level")
      .eq("id", courseId)
      .single();

    if (course) {
      courseInfo = `Curso: ${course.name} ${course.level ? `(${course.level})` : ""}`;
    }
  }

  // Fetch student info if provided
  let studentInfo = "";
  if (studentId) {
    const { data: student } = await supabase
      .from("students")
      .select("first_name, last_name, notes")
      .eq("id", studentId)
      .single();

    if (student) {
      studentInfo = `Alumno(a): ${student.first_name} ${student.last_name}`;
      if (student.notes) {
        studentInfo += `\nObservaciones previas: ${student.notes}`;
      }
    }
  }

  // Message type descriptions
  const MESSAGE_TYPES: Record<string, string> = {
    "felicitacion": "Mensaje de felicitación por logros, buen rendimiento o buena conducta",
    "aviso": "Aviso general informativo (pruebas, tareas, actividades, materiales)",
    "atraso": "Comunicación sobre inasistencias o atrasos frecuentes",
    "refuerzo": "Sugerencia de refuerzo o apoyo pedagógico para el/la estudiante",
    "reunion": "Citación o invitación a reunión de apoderados",
    "conducta": "Observación sobre la conducta del estudiante que requiere atención",
  };

  const TONE_LABELS: Record<string, string> = {
    "formal": "Formal y profesional. Usa usted, lenguaje institucional.",
    "neutral": "Neutro, profesional pero cercano. Respetuoso sin ser frío ni demasiado informal.",
    "cercano": "Cercano y cálido. Usa un tono amigable y empático, como un profesor que se preocupa.",
  };

  const typeLabel = MESSAGE_TYPES[messageType] || MESSAGE_TYPES["aviso"];
  const toneLabel = TONE_LABELS[tone] || TONE_LABELS["neutral"];

  // Style instructions if available
  const styleInstructions = styleProfile?.style_summary
    ? `
ESTILO DEL PROFESOR (adapta el mensaje para que suene natural al profesor):
- Tono habitual: ${styleProfile.style_summary.tone}
- Formalidad habitual: ${styleProfile.style_summary.formality}
- Frases típicas: ${(styleProfile.style_summary.common_phrases || []).join(", ")}
`
    : "";

  const prompt = `Eres un asistente experto en comunicación escolar chilena. Tu tarea es redactar un mensaje de un profesor dirigido a los apoderados (padres/tutores) de un alumno o curso.

TIPO DE MENSAJE: ${typeLabel}
TONO REQUERIDO: ${toneLabel}

${styleInstructions}

DATOS CONTEXTUALES:
${courseInfo || "Curso no especificado."}
${studentInfo || "Alumno no especificado (mensaje general)."}
${context ? `Instrucciones del profesor: ${context}` : "Sin instrucciones adicionales."}

REGLAS ESTRICTAS:
1. Redacta en español chileno profesional.
2. El mensaje debe sonar escrito por un profesor real, NO por una IA.
3. NO juzgues ni acuses. Describe observaciones y ofrece apoyo.
4. Siempre incluye un saludo inicial y un cierre cordial en el body.
5. Si es negativo (atraso, conducta), sé empático y constructivo.
6. Si es positivo (felicitación), sé genuino y motivador.
7. Extensión: 1-3 párrafos cortos (${ tone === "cercano" ? "puede ser más breve y directo" : "mantén estructura clara"}).
8. Termina con una invitación a coordinar si es necesario en el call_to_action.
9. Si no hay alumno específico, genera un mensaje general para el curso.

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
          subject: {
            type: Type.STRING,
            description: "El asunto del mensaje, ideal para correos electrónicos."
          },
          body: {
            type: Type.STRING,
            description: "El cuerpo principal del mensaje, incluyendo el saludo y cierre."
          },
          call_to_action: {
            type: Type.STRING,
            description: "El llamado a la acción final, ej. 'Por favor, confirmar recepción' o 'Agendar reunión'."
          }
        },
        required: ["subject", "body", "call_to_action"]
      }
    },
  });

  const responseText = response.text;
  if (!responseText) {
    throw new Error("Empty response from AI");
  }

  const messageData = JSON.parse(responseText) as { subject: string; body: string; call_to_action: string };

  await supabase.from("usage_events").insert({
    user_id: user.id,
    event_type: "generate_message",
    units: 1,
    meta: { model: "gemini-2.5-flash", message_type: messageType, tone },
  });

  return messageData;
}

export async function getMessages() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("*, courses(name), students(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function saveMessage(params: {
  courseId: string | null;
  studentId: string | null;
  messageType: string;
  tone: string;
  inputContext: string | null;
  outputText: string;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase.from("messages").insert({
    user_id: user.id,
    course_id: params.courseId || null,
    student_id: params.studentId || null,
    message_type: params.messageType,
    tone: params.tone,
    prompt_version: "v1",
    input_context: params.inputContext || null,
    output_text: params.outputText,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/app/comunicaciones");
  return { success: true };
}

export async function deleteMessage(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("messages").delete().eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/app/comunicaciones");
}
