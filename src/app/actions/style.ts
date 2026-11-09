"use server";

import { createClient } from "@/lib/supabase/server";
import { runAiOperation, type AiOrchestrationRequest, type AiOperationResult } from "@/lib/ai-orchestration";
import { runWithProfeaUsage } from "@/lib/profea-usage";
import { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";
import { checkFreeTextDataSafety } from "@/lib/ai-safety/data-safety-check";
import { mapUserFacingError, safeErrorInfo } from "@/lib/ai/user-facing-error";

const _styleDeps = {
  requireCurrentLegalAcceptance,
  createClient,
  checkFreeTextDataSafety,
  runWithProfeaUsage,
  runAiOperation,
};

export async function __setStyleDeps(
  mocks: Partial<typeof _styleDeps> & {
    runAiGateway?: (req: never) => Promise<{ result?: { text?: string }; text?: string } | unknown>;
  }
) {
  if (mocks.runAiGateway && !mocks.runAiOperation) {
    const gwMock = mocks.runAiGateway as (req: unknown) => Promise<{ result?: { text?: string }; text?: string }>;
    mocks.runAiOperation = (async <TOutput = unknown>(input: AiOrchestrationRequest<TOutput>): Promise<AiOperationResult<TOutput>> => {
      const gwRes = await gwMock(input);
      const text = gwRes?.result?.text ?? gwRes?.text;
      return {
        ok: true,
        dryRun: false,
        text,
        output: text as unknown as TOutput,
        trace: { executedSteps: [{ name: "provider", status: "completed" }] },
      } as unknown as AiOperationResult<TOutput>;
    }) as typeof _styleDeps.runAiOperation;
  }
  Object.assign(_styleDeps, mocks);
}

const SYSTEM_PROMPT = `
Eres un analista experto en sociolingüística y redacción docente. 
Tu objetivo es leer muestras de texto escritas por un profesor (comúnmente informes de notas o comunicaciones) 
y extraer su "perfil de estilo" para que una futura IA pueda redactar en su nombre sonando exactamente igual.

Debes analizar las muestras y entregar un JSON con esta estructura exacta según el esquema proporcionado.
`;

export async function generateStyleProfile(samples: string, options?: { idempotencyKey?: string }) {
  try {
    await _styleDeps.requireCurrentLegalAcceptance();

    const supabase = await _styleDeps.createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("No autorizado. Inicia sesión.");
    }

    if (!samples || typeof samples !== "string" || samples.length < 50) {
      throw new Error(
        "Se requiere un texto de muestra más largo (mín. 50 caracteres).",
      );
    }

    const safetyCheck = _styleDeps.checkFreeTextDataSafety(samples, {
      mode: "general",
    });
    if (safetyCheck.shouldBlock) {
      throw new Error(
        "Contenido sensible detectado en las muestras (nombres reales, rut, etc.). Por favor anonimiza el texto.",
      );
    }

    const response = await _styleDeps.runWithProfeaUsage({
      userId: user.id,
      operationType: "style",
      legacyEventType: "generate_style",
      idempotencyKey: options?.idempotencyKey,
      execute: async (usageCtx) => {
        return await _styleDeps.runAiOperation({
          operationKey: "style.generate",
          usageContext: usageCtx,
          prompt:
            SYSTEM_PROMPT +
            "\n\nTexto de muestra (saneado):\n" +
            safetyCheck.sanitizedText,
          temperature: 0.2,
          responseSchema: {
            type: "OBJECT",
            properties: {
              tone: {
                type: "STRING",
                description:
                  "Descriptores como 'Cálido', 'Directo', 'Formal', 'Empático', etc.",
              },
              formality: {
                type: "STRING",
                description: "'high', 'medium', o 'low'",
              },
              common_phrases: {
                type: "ARRAY",
                items: { type: "STRING" },
                description:
                  "lista de muletillas o frases hechas que usa recurrentemente",
              },
              dos: {
                type: "ARRAY",
                items: { type: "STRING" },
                description:
                  "lista de reglas sobre qué hacer al redactar en este estilo",
              },
              donts: {
                type: "ARRAY",
                items: { type: "STRING" },
                description:
                  "lista de cosas que NUNCA se deben hacer o decir en este estilo",
              },
            },
            required: ["tone", "formality", "common_phrases", "dos", "donts"],
          },
          safeContext: {
            kind: "ai_safe_context",
            safetyVersion: "1.0",
            sourceModule: "style",
            teacherReviewRequired: true,
            summary:
              SYSTEM_PROMPT +
              "\n\nTexto de muestra (saneado):\n" +
              safetyCheck.sanitizedText,
          },
          metadata: {
            userId: user.id,
            persistMetrics: true,
          },
        });
      },
    });

    const resObj = response as { result?: { text?: string } | string; text?: string } | string;
    const responseText =
      typeof resObj === "string"
        ? resObj
        : typeof resObj?.result === "string"
          ? resObj.result
          : resObj?.result?.text ?? resObj?.text;
    if (!responseText) {
      throw new Error("Empty response from AI");
    }

    return JSON.parse(responseText);
  } catch (error) {
    console.error("[STYLE_GENERATION_ERROR]", safeErrorInfo(error));
    throw new Error(mapUserFacingError(error));
  }
}

export async function saveStyleProfile(
  styleSummary: Record<string, unknown>
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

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

  return profile;
}

export async function getActiveStyleProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("style_profiles")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();

  return data;
}
