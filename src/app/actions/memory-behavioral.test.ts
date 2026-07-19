import { test, describe } from "node:test";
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
    eq(..._args: unknown[]) { return queryChain; },
    select(..._args: unknown[]) { return queryChain; },
  };
  return {
    auth: {
      getUser: async () => {
        authCallback?.();
        return { data: { user: { id: "123" } }, error: null };
      },
    },
    from: () => queryChain,
  } as unknown as SupabaseClient;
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
      assertWithinPlanLimit: async () => { limitCalled++; return true; },
      buildMemoryAiSafeContext: () => { buildSafeContextCalled++; return safeContextStub; },
      runAiGateway: async () => { gatewayCalled++; return makeGatewayResponse("{}"); },
      recordUsageEvent: async () => { usageRecorded++; },
    });

    let error: Error | null = null;
    try {
      await generateStudentMemory("student-1", "course-1", {});
    } catch (e) {
      error = e as Error;
    }

    assert.ok(error !== null);
    assert.strictEqual(error.message, "Legal guard blocked");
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
      assertWithinPlanLimit: async () => {
        limitCalled++;
        callOrder.push("limits");
        return true;
      },
      buildMemoryAiSafeContext: () => {
        buildSafeContextCalled++;
        callOrder.push("safeContext");
        return safeContextStub;
      },
      runAiGateway: async () => {
        gatewayCalled++;
        callOrder.push("gateway");
        return makeGatewayResponse(
          "{\"strengths\":[],\"improvements\":[],\"evolution\":\"\",\"action_plan\":\"\"}"
        );
      },
      recordUsageEvent: async () => {
        usageRecorded++;
        callOrder.push("recordUsage");
      },
    });

    await generateStudentMemory("student-1", "course-1", {});

    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 1);
    assert.strictEqual(buildSafeContextCalled, 1);
    assert.strictEqual(gatewayCalled, 1);
    assert.strictEqual(usageRecorded, 1);
    assert.deepStrictEqual(callOrder, [
      "legal", "auth", "limits", "safeContext", "gateway", "recordUsage",
    ]);
  });
});
