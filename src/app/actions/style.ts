"use server";

import { createClient } from "@/lib/supabase/server";
import { GoogleGenAI, Type } from "@google/genai";
import { assertWithinPlanLimit } from "@/lib/usage";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT = `
Eres un analista experto en sociolingüística y redacción docente. 
Tu objetivo es leer muestras de texto escritas por un profesor (comúnmente informes de notas o comunicaciones) 
y extraer su "perfil de estilo" para que una futura IA pueda redactar en su nombre sonando exactamente igual.

Debes analizar las muestras y entregar un JSON con esta estructura exacta según el esquema proporcionado.
`;

export async function generateStyleProfile(samples: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  if (!samples || typeof samples !== "string" || samples.length < 50) {
    throw new Error("Se requiere un texto de muestra más largo (mín. 50 caracteres).");
  }

  const canGenerate = await assertWithinPlanLimit(user.id, "generate_style", 1);
  if (!canGenerate) {
    throw new Error("Has alcanzado el límite de tu plan este mes.");
  }

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      { role: "user", parts: [{ text: SYSTEM_PROMPT + "\n\nTexto de muestra:\n" + samples }] }
    ],
    config: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          tone: {
            type: Type.STRING,
            description: "Descriptores como 'Cálido', 'Directo', 'Formal', 'Empático', etc."
          },
          formality: {
            type: Type.STRING,
            description: "'high', 'medium', o 'low'"
          },
          common_phrases: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "lista de muletillas o frases hechas que usa recurrentemente"
          },
          dos: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "lista de reglas sobre qué hacer al redactar en este estilo"
          },
          donts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "lista de cosas que NUNCA se deben hacer o decir en este estilo"
          }
        },
        required: ["tone", "formality", "common_phrases", "dos", "donts"]
      }
    }
  });

  const responseText = response.text;
  if (!responseText) {
    throw new Error("Empty response from AI");
  }

  const resultObject = JSON.parse(responseText);

  await supabase.from("usage_events").insert({
    user_id: user.id,
    event_type: "generate_style",
    units: 1,
    meta: { model: "gemini-2.5-flash" },
  });

  return resultObject;
}

export async function saveStyleProfile(
  styleSummary: Record<string, unknown>,
  samplesText: string
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  // Soft delete (archive) previous profiles
  await supabase
    .from("style_profiles")
    .update({ status: "archived" })
    .eq("user_id", user.id)
    .eq("status", "active");

  // Insert new profile
  const { data: profile, error: profileError } = await supabase
    .from("style_profiles")
    .insert({
      user_id: user.id,
      status: "active",
      style_summary: styleSummary,
    })
    .select()
    .single();

  if (profileError) throw new Error(profileError.message);

  // Insert the raw sample
  const { error: sampleError } = await supabase
    .from("style_samples")
    .insert({
      user_id: user.id,
      style_profile_id: profile.id,
      source: "upload",
      text_excerpt: samplesText.substring(0, 10000), // Protect DB size
    });

  if (sampleError) throw new Error(sampleError.message);

  return profile;
}

export async function getActiveStyleProfile() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("style_profiles")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  return data;
}
