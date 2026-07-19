/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, describe } from "node:test";
import assert from "node:assert";
import { generateStudentMemory, __setMemoryDeps } from "./memory";

describe("Memory Behavioral Guard", () => {
  test("Without legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let buildSafeContextCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;

    await __setMemoryDeps({
      requireCurrentLegalAcceptance: async () => {
        legalGuardCalled++;
        throw new Error("Legal guard blocked");
      },
      assertWithinPlanLimit: async () => { limitCalled++; return true; },
      buildMemoryAiSafeContext: () => { buildSafeContextCalled++; return { safePromptContext: "", alias: "", safetyCheck: { shouldBlock: false, sanitizedText: "", hasMatches: false } as any }; },
      runAiGateway: async () => { gatewayCalled++; return { text: "{}" } as any; },
      recordUsageEvent: async () => { usageRecorded++; }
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
      requireCurrentLegalAcceptance: async () => {
        legalGuardCalled++;
        callOrder.push("legal");
        return { userId: "123", user: {} as any };
      },
      createClient: async () => {
        callOrder.push("auth");
        return { 
          auth: { getUser: async () => ({ data: { user: { id: "123" } } }) },
          from: () => ({
            select: () => ({ eq: () => ({ single: async () => ({ data: {} }), eq: () => ({ single: async () => ({ data: {} }) }) }) })
          })
        } as any;
      },
      assertWithinPlanLimit: async () => {
        limitCalled++;
        callOrder.push("limits");
        return true;
      },
      buildMemoryAiSafeContext: () => {
        buildSafeContextCalled++;
        callOrder.push("safeContext");
        return { safePromptContext: "", alias: "", safetyCheck: { shouldBlock: false, sanitizedText: "", hasMatches: false } as any };
      },
      runAiGateway: async () => {
        gatewayCalled++;
        callOrder.push("gateway");
        return { text: "{\"strengths\":[],\"improvements\":[],\"evolution\":\"\",\"action_plan\":\"\"}" } as any;
      },
      recordUsageEvent: async () => {
        usageRecorded++;
        callOrder.push("recordUsage");
      }
    });

    await generateStudentMemory("student-1", "course-1", {});

    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 1);
    assert.strictEqual(buildSafeContextCalled, 1);
    assert.strictEqual(gatewayCalled, 1);
    assert.strictEqual(usageRecorded, 1);
    assert.deepStrictEqual(callOrder, ["legal", "auth", "limits", "safeContext", "gateway", "recordUsage"]);
  });
});
