/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, prefer-const */
import { describe, it as test, expect } from "vitest";
import assert from "node:assert";
import { generateStudentMemory, __setMemoryDeps } from "./memory";
import type { requireCurrentLegalAcceptance } from "@/lib/legal/server-legal-guard";
import type { createClient } from "@/lib/supabase/server";
import type { AiGatewayResponse } from "@/lib/ai/provider-gateway";
import type { DataSafetyCheckResult } from "@/lib/ai-safety/data-safety-check";

type LegalResult = Awaited<ReturnType<typeof requireCurrentLegalAcceptance>>;
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** Minimal stub that satisfies SupabaseClient for unit tests only. */
function makeSupabaseStub(authCallback?: () => void): SupabaseClient {
  const queryChain = {
    single: async () => ({ data: {}, error: null }),
    eq(..._args: unknown[]) {
      return queryChain;
    },
    select(..._args: unknown[]) {
      return queryChain;
    },
  };
  const client: unknown = {
    auth: {
      getUser: async () => {
        authCallback?.();
        return { data: { user: { id: "123" } }, error: null };
      },
    },
    from: () => queryChain,
  };
  return client as SupabaseClient;
}

/** Minimal safe-context result for tests — no PII detected. */
const safeContextStub = {
  safePromptContext: "",
  alias: "",
  safetyCheck: {
    level: "green",
    findings: [],
    shouldBlock: false,
    sanitizedText: "",
  } satisfies Partial<DataSafetyCheckResult> as DataSafetyCheckResult,
};

/** Minimal conformant AiGatewayResponse for tests. */
function makeGatewayResponse(text: string): AiGatewayResponse {
  return {
    text,
    provider: "gemini",
    operation: "memory_generate",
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

describe("Memory Behavioral Guard", () => {
  test("Without legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let buildSafeContextCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;

    await __setMemoryDeps({
      requireCurrentLegalAcceptance: async (): Promise<LegalResult> => {
        legalGuardCalled++;
        throw new Error("Legal guard blocked");
      },
      runWithProfeaUsage: (async (i: any) => {
        limitCalled++;
        return { result: await i.execute() };
      }) as Parameters<typeof __setMemoryDeps>[0]["runWithProfeaUsage"],
      buildMemoryAiSafeContext: () => {
        buildSafeContextCalled++;
        return safeContextStub;
      },
      runAiGateway: async () => {
        gatewayCalled++;
        return makeGatewayResponse("{}");
      },
    });

    let error: Error | null = null;
    try {
      await generateStudentMemory("student-1", "course-1", {});
    } catch (e) {
      error = e as Error;
    }

    assert.ok(error !== null);
    assert.strictEqual(error.message, "No se pudo completar la operación de IA en este momento. Intenta nuevamente.");
    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 0);
    assert.strictEqual(buildSafeContextCalled, 0);
    assert.strictEqual(gatewayCalled, 0);
    assert.strictEqual(usageRecorded, 0);
  });

  test("With legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let buildSafeContextCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;
    const callOrder: string[] = [];

    await __setMemoryDeps({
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
      }) as Parameters<typeof __setMemoryDeps>[0]["runWithProfeaUsage"],
      buildMemoryAiSafeContext: () => {
        buildSafeContextCalled++;
        callOrder.push("safeContext");
        return safeContextStub;
      },
      getStudentHistory: (async () => ({
        success: true,
        events: [
          {
            id: "msg-1",
            type: "message",
            sourceId: "src-1",
            occurredAt: "2026-07-20T10:00:00Z",
            title: "Ok",
            summary: "Ok",
            status: "sent",
          },
        ],
        documents: [],
        assessments: [],
        messages: [],
      })) as NonNullable<Parameters<typeof __setMemoryDeps>[0]["getStudentHistory"]>,
      runAiGateway: async () => {
        gatewayCalled++;
        callOrder.push("gateway");
        return makeGatewayResponse(
          '{"strengths":[],"improvements":[],"evolution":"","action_plan":""}',
        );
      },
    });

    await generateStudentMemory("student-1", "course-1", {});

    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 1);
    assert.strictEqual(buildSafeContextCalled, 1);
    assert.strictEqual(gatewayCalled, 1);
    assert.strictEqual(usageRecorded, 0);
    assert.deepStrictEqual(callOrder, [
      "legal",
      "auth",
      "safeContext",
      "limits",
      "gateway",
    ]);
  });
});
