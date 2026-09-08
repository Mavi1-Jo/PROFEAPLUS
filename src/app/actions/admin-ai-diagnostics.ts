"use server";

import { createClient } from "@/lib/supabase/server";
import { runAiOperation } from "@/lib/ai-orchestration";
import { requireAdminAiExecutionContext } from "@/lib/profea-usage";
import { GEMINI_FLASH_MODEL } from "@/lib/ai/models";

function getCleanGeminiApiKey(): string | undefined {
  const raw = process.env.GEMINI_API_KEY;
  if (!raw) return undefined;
  return raw.trim().replace(/^['"]|['"]$/g, "");
}

export type AiDiagnosticsResult = {
  ok: boolean;
  apiKeyPresent: boolean;
  apiKeyVariableUsed: string;
  configuredModel: string;
  vercelEnv: string;
  testStatus: "OK" | "ENV_MISSING" | "INVALID_KEY" | "QUOTA_EXHAUSTED" | "MODEL_UNAVAILABLE" | "PROVIDER_ERROR" | "UNKNOWN";
  errorMessage?: string;
};

export async function runAdminAiDiagnostics(): Promise<AiDiagnosticsResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("No autenticado");
  }

  const { data: adminData } = await supabase
    .from("admin_users")
    .select("is_active")
    .eq("id", user.id)
    .single();

  if (!adminData || !adminData.is_active) {
    throw new Error("No autorizado");
  }

  // Verificar admin y obtener contexto de ejecución verificado
  const adminUsageContext = await requireAdminAiExecutionContext(user.id);

  const apiKey = getCleanGeminiApiKey();
  const vercelEnv = process.env.VERCEL_ENV || "development";
  const model = GEMINI_FLASH_MODEL; // El que usa planificación

  const result: AiDiagnosticsResult = {
    ok: false,
    apiKeyPresent: !!apiKey,
    apiKeyVariableUsed: "GEMINI_API_KEY",
    configuredModel: model,
    vercelEnv: vercelEnv,
    testStatus: "UNKNOWN",
  };

  if (!apiKey) {
    result.testStatus = "ENV_MISSING";
    return result;
  }

  try {
    // Prueba mínima de conectividad
    const aiResult = await runAiOperation({
      operationKey: "admin.ai_diagnostic",
      usageContext: adminUsageContext,
      prompt: "Responde solo: OK",
      model: model,
      metadata: {
        userId: null,
        persistMetrics: false,
        maxOutputTokens: 10,
      },
    });

    if (aiResult.text?.includes("OK")) {
      result.ok = true;
      result.testStatus = "OK";
    } else {
      result.testStatus = "UNKNOWN";
      result.errorMessage = "Respuesta inesperada: " + aiResult.text;
    }
  } catch (err: unknown) {
    const error = err as Error;
    const msg = error.message || String(error);
    
    if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
      result.testStatus = "QUOTA_EXHAUSTED";
    } else if (/403|401|API_KEY_INVALID/i.test(msg)) {
      result.testStatus = "INVALID_KEY";
    } else if (/404|not found|model/i.test(msg)) {
      result.testStatus = "MODEL_UNAVAILABLE";
    } else if (/500|503|fetch failed|internal/i.test(msg)) {
      result.testStatus = "PROVIDER_ERROR";
    } else {
      result.testStatus = "UNKNOWN";
    }
    result.errorMessage = msg;
  }

  return result;
}
