/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, describe } from "node:test";
import assert from "node:assert";
import { generateStyleProfile, __setStyleDeps } from "./style";

describe("Style Behavioral Guard", () => {
  test("Without legal acceptance", async () => {
    let legalGuardCalled = 0;
    let limitCalled = 0;
    let checkSafetyCalled = 0;
    let gatewayCalled = 0;
    let usageRecorded = 0;

    await __setStyleDeps({
      requireCurrentLegalAcceptance: async () => {
        legalGuardCalled++;
        throw new Error("Legal guard blocked");
      },
      assertWithinPlanLimit: async () => { limitCalled++; return true; },
      checkFreeTextDataSafety: () => { checkSafetyCalled++; return { shouldBlock: false, sanitizedText: "", hasMatches: false } as any; },
      runAiGateway: async () => { gatewayCalled++; return { text: "{}" } as any; },
      recordUsageEvent: async () => { usageRecorded++; }
    });

    let error: Error | null = null;
    try {
      await generateStyleProfile("Este es un texto de prueba suficientemente largo para superar la validación de los 50 caracteres.");
    } catch (e) {
      error = e as Error;
    }

    assert.ok(error !== null);
    assert.strictEqual(error.message, "Legal guard blocked");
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
      requireCurrentLegalAcceptance: async () => {
        legalGuardCalled++;
        callOrder.push("legal");
        return { userId: "123", user: {} as any };
      },
      createClient: async () => {
        callOrder.push("auth");
        return { auth: { getUser: async () => ({ data: { user: { id: "123" } } }) } } as any;
      },
      assertWithinPlanLimit: async () => {
        limitCalled++;
        callOrder.push("limits");
        return true;
      },
      checkFreeTextDataSafety: () => {
        checkSafetyCalled++;
        callOrder.push("sanitation");
        return { shouldBlock: false, sanitizedText: "Texto saneado", hasMatches: true } as any;
      },
      runAiGateway: async (args: unknown) => {
        const typedArgs = args as { prompt: string };
        assert.ok(typedArgs.prompt.includes("Texto saneado"));
        assert.ok(!typedArgs.prompt.includes("RUT 12.345.678-9"));
        gatewayCalled++;
        callOrder.push("gateway");
        return { text: "{\"tone\":\"\",\"formality\":\"\",\"common_phrases\":[],\"dos\":[],\"donts\":[]}" } as any;
      },
      recordUsageEvent: async () => {
        usageRecorded++;
        callOrder.push("recordUsage");
      }
    });

    await generateStyleProfile("Este es un texto de prueba suficientemente largo para superar la validación de los 50 caracteres con RUT 12.345.678-9 de alumno Juan.");

    assert.strictEqual(legalGuardCalled, 1);
    assert.strictEqual(limitCalled, 1);
    assert.strictEqual(checkSafetyCalled, 1);
    assert.strictEqual(gatewayCalled, 1);
    assert.strictEqual(usageRecorded, 1);
    assert.deepStrictEqual(callOrder, ["legal", "auth", "limits", "sanitation", "gateway", "recordUsage"]);
  });
});
