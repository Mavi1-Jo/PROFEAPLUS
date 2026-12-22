/**
 * PROFEA-28 / PROFEA-720 — por la ruta Vercel AI Gateway el esquema de salida estructurada
 * viaja al modelo (instrucción de sistema + response_format json_object). Antes solo viajaba
 * `json_object`, el modelo devolvía otros nombres de campo y la validación fail-closed rechazaba
 * la respuesta (500 en producción). Sin proveedor real: manejador de prueba del transporte.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@google/genai", () => ({
  Type: { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING", NUMBER: "NUMBER", INTEGER: "INTEGER", BOOLEAN: "BOOLEAN" },
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return { models: { generateContent: vi.fn().mockResolvedValue({ text: "direct gemini (must not be used)" }) } };
  }),
}));
vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import { runAiGateway, toPlainJsonSchema, withJsonSchemaInstruction, type AiGatewayJsonSchema } from "@/lib/ai/provider-gateway";
import {
  registerGatewayTestHandler,
  clearGatewayTestHandlers,
  type VercelGatewayPreparedRequest,
} from "@/lib/ai-orchestration/vercel-ai-gateway-transport";
import { resetRuntimeExecutionAuthority, clearCustomAdapterHandlers } from "@/lib/ai-orchestration/runtime-router";
import {
  runtimeRoutingSnapshotStore,
  resetSnapshotRefreshFailureState,
} from "@/lib/ai-orchestration/runtime-router/snapshot-store";
import { resetSharedBudgetGuard } from "@/lib/ai-orchestration/control-plane/budget-guard";

const SAFE = { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true };
const origEnv = { ...process.env };

const SCHEMA: AiGatewayJsonSchema = {
  type: "OBJECT",
  properties: {
    subject: { type: "STRING", description: "Asunto" },
    body: { type: "STRING" },
    call_to_action: { type: "STRING" },
  },
  required: ["subject", "body", "call_to_action"],
};

describe("toPlainJsonSchema / withJsonSchemaInstruction", () => {
  it("convierte tipos a minúscula y conserva campos obligatorios y descripciones", () => {
    expect(toPlainJsonSchema(SCHEMA)).toEqual({
      type: "object",
      properties: {
        subject: { type: "string", description: "Asunto" },
        body: { type: "string" },
        call_to_action: { type: "string" },
      },
      required: ["subject", "body", "call_to_action"],
    });
  });
  it("sin esquema no altera la instrucción; con esquema la antepone sin perder la original", () => {
    expect(withJsonSchemaInstruction("base", undefined)).toBe("base");
    const out = withJsonSchemaInstruction("base", SCHEMA)!;
    expect(out.startsWith("base")).toBe(true);
    expect(out).toContain('"call_to_action"');
    expect(withJsonSchemaInstruction(undefined, SCHEMA)).toContain('"subject"');
  });
});

describe("runAiGateway (ruta Gateway) envía el esquema al modelo", () => {
  beforeEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    resetSharedBudgetGuard();
    process.env = { ...origEnv };
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, no secreto
  });
  afterEach(() => {
    resetRuntimeExecutionAuthority();
    clearCustomAdapterHandlers();
    clearGatewayTestHandlers();
    runtimeRoutingSnapshotStore.clearSnapshot();
    resetSnapshotRefreshFailureState();
    resetSharedBudgetGuard();
    process.env = { ...origEnv };
  });

  it("la solicitud lleva el esquema y acepta una respuesta con los campos exactos", async () => {
    let seen: VercelGatewayPreparedRequest | null = null;
    registerGatewayTestHandler(async (req) => {
      seen = req;
      return {
        text: JSON.stringify({ subject: "Aviso", body: "Estimado apoderado", call_to_action: "Confirmar" }),
        selectedInferenceProvider: "google",
      };
    });
    const res = await runAiGateway({
      operation: "style_generate",
      prompt: "Redacta un aviso",
      responseSchema: SCHEMA,
      safetyMetadata: SAFE,
      userId: "u1",
    });
    expect(res.text).toContain("call_to_action");
    expect(seen!.systemInstruction).toContain('"call_to_action"');
    expect(seen!.systemInstruction).toContain('"required"');
  });

  it("una respuesta con otros nombres de campo sigue rechazándose (fail-closed)", async () => {
    registerGatewayTestHandler(async () => ({
      text: JSON.stringify({ asunto: "x", cuerpo: "y" }),
      selectedInferenceProvider: "google",
    }));
    await expect(
      runAiGateway({ operation: "style_generate", prompt: "x", responseSchema: SCHEMA, safetyMetadata: SAFE, userId: "u1" }),
    ).rejects.toThrow(/schema|esquema|required/i);
  });

  it("sin esquema no se agrega instrucción de JSON", async () => {
    let seen: VercelGatewayPreparedRequest | null = null;
    registerGatewayTestHandler(async (req) => {
      seen = req;
      return { text: "hola", selectedInferenceProvider: "google" };
    });
    await runAiGateway({ operation: "style_generate", prompt: "hola", safetyMetadata: SAFE, userId: "u1" });
    expect(seen!.systemInstruction ?? "").not.toContain("JSON Schema");
  });
});
