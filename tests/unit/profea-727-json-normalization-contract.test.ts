/**
 * PROFEA-727 — por la ruta Vercel AI Gateway se conserva la limpieza de bloques Markdown y la
 * solicitud json_object con esquema, sin aceptar cargas inválidas ni incompletas.
 * Sin proveedor real: manejador de prueba del transporte.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@google/genai", () => ({
  Type: { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING", NUMBER: "NUMBER", INTEGER: "INTEGER", BOOLEAN: "BOOLEAN" },
  GoogleGenAI: vi.fn(),
}));
vi.mock("@/lib/ai/ai-metrics-persistence", () => ({
  persistAiGatewayMetricsSafe: vi.fn().mockResolvedValue({ ok: true }),
}));

import { runAiGateway, type AiGatewayJsonSchema } from "@/lib/ai/provider-gateway";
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

const origEnv = { ...process.env };

const SCHEMA: AiGatewayJsonSchema = {
  type: "OBJECT",
  properties: { subject: { type: "STRING" }, body: { type: "STRING" } },
  required: ["subject", "body"],
};

let seen: VercelGatewayPreparedRequest | null = null;

function reply(text: string) {
  registerGatewayTestHandler(async (req) => {
    seen = req;
    return { text, selectedInferenceProvider: "google" };
  });
}

const run = () =>
  runAiGateway({
    operation: "style_generate",
    prompt: "Redacta un aviso",
    responseSchema: SCHEMA,
    safetyMetadata: { safeContextApplied: true, dataSafetyCheckApplied: true, teacherReviewRequired: true },
    userId: "u1",
  });

function reset() {
  resetRuntimeExecutionAuthority();
  clearCustomAdapterHandlers();
  clearGatewayTestHandlers();
  runtimeRoutingSnapshotStore.clearSnapshot();
  resetSnapshotRefreshFailureState();
  resetSharedBudgetGuard();
  process.env = { ...origEnv };
}

describe("PROFEA-727 — normalización de JSON y validación de esquema en la ruta Gateway", () => {
  beforeEach(() => {
    reset();
    seen = null;
    process.env.AI_GATEWAY_API_KEY = "test-dummy-gateway-credential"; // dummy, no secreto
  });
  afterEach(reset);

  it("pide json_object cuando hay esquema", async () => {
    reply(JSON.stringify({ subject: "Aviso", body: "Hola" }));
    await run();
    expect(seen!.responseFormat).toEqual({ type: "json_object" });
  });

  it.each([
    ["bloque ```json", '```json\n{"subject":"Aviso","body":"Hola"}\n```'],
    ["texto alrededor", 'Aquí está:\n{"subject":"Aviso","body":"Hola"}\nSaludos.'],
  ])("limpia %s y entrega solo el JSON", async (_name, raw) => {
    reply(raw);
    const res = await run();
    expect(JSON.parse(res.text)).toEqual({ subject: "Aviso", body: "Hola" });
  });

  it.each([
    ["incompleta dentro de un bloque", '```json\n{"subject":"Aviso"}\n```'],
    ["truncada", '```json\n{"subject":"Aviso","body":"Ho'],
  ])("rechaza una carga %s", async (_name, raw) => {
    reply(raw);
    await expect(run()).rejects.toThrow(/schema|not valid JSON/i);
  });
});
