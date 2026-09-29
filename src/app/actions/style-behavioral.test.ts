/* eslint-disable @typescript-eslint/no-explicit-any, prefer-const */
import { describe, it as test, expect } from "vitest";
import assert from "node:assert";
import { generateStyleProfile, __setStyleDeps } from "./style";
import type { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";
import type { createClient } from "@/lib/supabase/server";
import type {
  AiGatewayResponse,
  AiGatewayRequest,
} from "@/lib/ai/provider-gateway";
import type { DataSafetyCheckResult } from "@/lib/ai-safety/data-safety-check";

type LegalResult = Awaited<ReturnType<typeof requireCurrentLegalAcceptance>>;
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Minimal Supabase stub for unit tests. */
function makeSupabaseStub(): SupabaseClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user: { id: "123" } },
        error: null,
      }),
    },
  } as SupabaseClient;
}

/** Non-blocking safety result (green = allowed). */
const safetyAllowedStub: DataSafetyCheckResult = {
  level: "green",
  findings: [],
  shouldBlock: false,
  sanitizedText: "",
};

/** Non-blocking safety result that returns sanitized text for order tracking. */
const safetyWithSanitizationStub: DataSafetyCheckResult = {
  level: "green",
  findings: [],
  shouldBlock: false,
  sanitizedText: "Texto saneado",
};

/** Conformant AiGatewayResponse stub for style operation. */
function makeStyleGatewayResponse(): AiGatewayResponse {
  return {
    text: JSON.stringify({
      tone: "",
      formality: "",
      common_phrases: [],
      dos: [],
      donts: [],
    }),
    provider: "gemini",
    operation: "style_generate",
    metrics: {
      estimatedInputTokens: 0,
      estimatedOutputTokens: 0,
      estimatedTotalTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 0,
      blockedBeforeProvider: false,
    },
  };
}

describe("Style Behavioral Guard", () => {
  test("Without legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let checkSafetyCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;

    await __setStyleDeps({
      requireCurrentLegalAcceptance: async (): Promise<LegalResult> => {
        legalGuardCalled++;
        throw new Error("Legal guard blocked");
      },
      runWithProfeaUsage: (async (i: any) => {
        limitCalled++;
        return { result: await i.execute() };
      }) as Parameters<typeof __setStyleDeps>[0]["runWithProfeaUsage"],
      checkFreeTextDataSafety: () => {
        checkSafetyCalled++;
        return safetyAllowedStub;
      },
      runAiGateway: async () => {
        gatewayCalled++;
        return makeStyleGatewayResponse();
      },
    });

    let error: Error | null = null;
    try {
      await generateStyleProfile(
        "Este es un texto de prueba suficientemente largo para superar la validación de los 50 caracteres.",
      );
    } catch (e) {
      error = e as Error;
    }

    assert.ok(error !== null);
    assert.strictEqual(error.message, "No se pudo completar la operación de IA en este momento. Intenta nuevamente.");
    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 0);
    assert.strictEqual(checkSafetyCalled, 0);
    assert.strictEqual(gatewayCalled, 0);
    assert.strictEqual(usageRecorded, 0);
  });

  test("With legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let checkSafetyCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;
    const callOrder: string[] = [];

    await __setStyleDeps({
      requireCurrentLegalAcceptance: async (): Promise<LegalResult> => {
        legalGuardCalled++;
        callOrder.push("legal");
        return { userId: "123", user: { id: "123" } as LegalResult["user"] };
      },
      createClient: async (): Promise<SupabaseClient> => {
        callOrder.push("auth");
        return makeSupabaseStub();
      },
      runWithProfeaUsage: (async (i: any) => {
        limitCalled++;
        callOrder.push("limits");
        return { result: await i.execute() };
      }) as Parameters<typeof __setStyleDeps>[0]["runWithProfeaUsage"],
      checkFreeTextDataSafety: () => {
        checkSafetyCalled++;
        callOrder.push("sanitation");
        return safetyWithSanitizationStub;
      },
      runAiGateway: async (request: AiGatewayRequest) => {
        assert.ok(
          request.prompt.includes("Texto saneado"),
          "Gateway must receive sanitized text",
        );
        assert.ok(
          !request.prompt.includes("RUT 12.345.678-9"),
          "Gateway must not receive raw PII",
        );
        gatewayCalled++;
        callOrder.push("gateway");
        return makeStyleGatewayResponse();
      },
    });

    await generateStyleProfile(
      "Este es un texto de prueba suficientemente largo para superar la validación de los 50 caracteres con RUT 12.345.678-9 de alumno Juan.",
    );

    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 1);
    assert.strictEqual(checkSafetyCalled, 1);
    assert.strictEqual(gatewayCalled, 1);
    assert.strictEqual(usageRecorded, 0);
    assert.deepStrictEqual(callOrder, [
      "legal",
      "auth",
      "sanitation",
      "limits",
      "gateway",
    ]);
  });
});
