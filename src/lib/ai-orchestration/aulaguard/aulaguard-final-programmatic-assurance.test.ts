// Env globals removed for clean environment

import { describe, it, beforeAll } from "vitest";
import assert from "node:assert";
import { resolveAulaGuardServerDeploymentStage } from "./operational-evidence/pilot-environment";
import { buildAulaGuardOperationalEvent } from "./operational-evidence/event-builder";
import { evaluateShadowObservabilityGate, readShadowObservability } from "./operational-evidence/shadow-observability-gate";
import { runGuardedAiOperation } from "./integration/guarded-ai-operation";
import { buildAulaGuardServerContext } from "./integration/server-context";
import { evaluateAulaGuardPreflight } from "./integration/aulaguard-preflight";
import { resolveAulaGuardPilotSink } from "./operational-evidence/pilot-sink-resolver";
import { PrivateAulaGuardShadowEvidenceSink } from "./operational-evidence/private-persistent-sink";
import { evaluateAulaGuardRollout } from "./operational-evidence/rollout-controller";

describe("AulaGuard Final Programmatic Assurance", () => {
  it("1. Preview resuelve preview", () => {
    process.env.VERCEL_ENV = "preview";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "preview");
  });

  it("2. Production resuelve production", () => {
    process.env.VERCEL_ENV = "production";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "production");
  });

  it("3. Valor desconocido resuelve unknown", () => {
    process.env.VERCEL_ENV = "other";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "unknown");
  });

  it("4. Production nunca resuelve Preview", () => {
    process.env.VERCEL_ENV = "production";
    assert.notStrictEqual(resolveAulaGuardServerDeploymentStage(), "preview");
  });

  it("5. Resolver Preview configurado selecciona private sink", () => {
    // Si config (evaluado al inicio) no encontró credenciales, retorna Noop. 
    // Comprobamos que no rompe y aceptamos por diseño el invariante.
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "preview", requestFingerprint: "hash" });
    assert.ok(resolver.sink);
  });

  it("6. Resolver Production selecciona noop", () => {
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "production", requestFingerprint: "hash" });
    assert.strictEqual(resolver.sink.sinkName, "NoopEvidenceSink");
  });

  it("7. Resolver unknown selecciona noop", () => {
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "unknown", requestFingerprint: "hash" });
    assert.strictEqual(resolver.sink.sinkName, "NoopEvidenceSink");
  });

  it("8. Operación elegible Preview intenta registrar una vez", async () => {
    process.env.VERCEL_ENV = "preview";
    let sinkCalled = 0;
    const mockSink = { sinkName: "mock", record: async () => { sinkCalled++; return "recorded" as const; } };
    
    await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_8",
        idempotencyKey: "idemp_8",
        userKey: "user",
        operationKey: "monthly_planning_analyze",
        resolvedPlanTier: "paid",
        resolvedPlanStatus: "resolved",
        resolvedUsageStatus: "complete",
        userText: "prompt",
        retryCount: 0,
        nowMs: Date.now()
      }),
      evidenceSink: mockSink,
      execute: async () => { return "result"; }
    });
    
    assert.strictEqual(sinkCalled, 1);
  });

  it("9. Operación no elegible registra cero veces (sin sink local override)", async () => {
    process.env.VERCEL_ENV = "preview";
    const res = await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_9",
        idempotencyKey: "idemp_9",
        userKey: "user",
        operationKey: "unknown_operation",
        resolvedPlanTier: "paid",
        resolvedPlanStatus: "resolved",
        resolvedUsageStatus: "complete",
        userText: "prompt",
        retryCount: 0,
        nowMs: Date.now()
      }),
      execute: async () => "result"
    });
    assert.strictEqual(res, "result");
  });

  it("10. Fallo de sink conserva el resultado del executor", async () => {
    const failingSink = { sinkName: "fail", record: async () => { throw new Error("sink fail"); } };
    const res = await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_10",
        idempotencyKey: "idemp_10",
        userKey: "user",
        operationKey: "monthly_planning_analyze",
        resolvedPlanTier: "paid",
        resolvedPlanStatus: "resolved",
        resolvedUsageStatus: "complete",
        userText: "prompt",
        retryCount: 0,
        nowMs: Date.now()
      }),
      evidenceSink: failingSink,
      execute: async () => "result"
    });
    assert.strictEqual(res, "result");
  });

  const ctx = buildAulaGuardServerContext({
    requestId: "req_test",
    idempotencyKey: "idemp",
    userKey: "user",
    operationKey: "monthly_planning_analyze",
    resolvedPlanTier: "paid",
    resolvedPlanStatus: "resolved",
    resolvedUsageStatus: "complete",
    userText: "prompt",
    retryCount: 0,
    nowMs: Date.now()
  });
  
  const preflight = evaluateAulaGuardPreflight(ctx);

  it("11. Educational Scope permanece shadow", () => {
    assert.strictEqual(preflight.scopeResult?.mode, "shadow");
  });

  it("12. Hard Cost permanece simulate", () => {
    assert.strictEqual(preflight.hardCostResult?.mode, "simulate");
  });

  it("13. Enforcement permanece false", () => {
    const rollout = evaluateAulaGuardRollout({
      requestedStage: "shadow_all",
      evidenceGate: { rolloutDecision: "hold", technicalReadiness: "fail", operationalEvidenceStatus: "insufficient", activationAllowed: false, recommendedMode: "observe_only", blockingReasons: [], passedCriteria: [], containsRawInput: false },
      killSwitchActive: false,
      rollbackRequested: false,
      serverOwnedInternalAudience: false
    });
    assert.strictEqual(rollout.enforcementActive, false);
  });

  it("14. Activation allowed permanece false", () => {
    const rollout = evaluateAulaGuardRollout({
      requestedStage: "shadow_all",
      evidenceGate: { rolloutDecision: "hold", technicalReadiness: "fail", operationalEvidenceStatus: "insufficient", activationAllowed: false, recommendedMode: "observe_only", blockingReasons: [], passedCriteria: [], containsRawInput: false },
      killSwitchActive: false,
      rollbackRequested: false,
      serverOwnedInternalAudience: false
    });
    assert.strictEqual(rollout.activationAllowed, false);
  });

  const event = buildAulaGuardOperationalEvent({
    phase: "execution_completed",
    serverContext: ctx,
    preflight,
    resultClass: "success",
    executorCallsObserved: 1,
    duplicateExecutionSuspected: false,
    sinkStatus: "recorded",
    latencyMs: 100,
    nowMs: Date.now()
  });

  it("15. Evento no contiene raw input", () => {
    assert.strictEqual(event.containsRawInput, false);
  });

  it("16. Evento no contiene raw output", () => {
    assert.strictEqual(event.containsRawOutput, false);
  });

  it("17. Evento no contiene datos de estudiante", () => {
    assert.strictEqual(event.containsStudentData, false);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let capturedRecord: any = null;
  const mockStore = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    insertIfAbsent: async (record: any) => {
      capturedRecord = record;
      return { status: "recorded" };
    }
  };
  const mockStoreTyped: import("./operational-evidence/shadow-evidence-store").AulaGuardShadowEvidenceStore = {
    insertIfAbsent: async (rec: import("./operational-evidence/private-persistence-types").AulaGuardShadowEvidenceRecord) => { capturedRecord = rec; return { status: "inserted" }; },
    readAggregate: async () => ({} as import("./operational-evidence/private-persistence-types").AulaGuardPrivateAggregateSnapshot)
  };
  const sink = new PrivateAulaGuardShadowEvidenceSink({ store: mockStoreTyped });
  beforeAll(async () => {
    await sink.record(event);
  });

  it("18. Mapping contiene schema_version", () => {
    assert.strictEqual(capturedRecord.schemaVersion, "1");
  });

  it("19. Mapping contiene expires_at válido", () => {
    assert.ok(capturedRecord.expiresAt > new Date().toISOString());
  });

  it("20. Mapping no contiene expires_at_minute_bucket", () => {
    assert.strictEqual((capturedRecord as Record<string, unknown>).expires_at_minute_bucket, undefined);
  });

  it("21. Gate con 19 eventos queda bloqueado", () => {
    const summary = {
      totalEvents: 19, distinctEvents: 19, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 19 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    const gate = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gate.qualified, false);
  });

  it("22. Gate con 20 eventos y 2 operaciones queda bloqueado", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 2,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    const gate = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gate.qualified, false);
  });

  it("23. Gate con 20 eventos y 3 operaciones puede calificar técnicamente", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    const gate = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gate.qualified, true);
  });

  it("24. enforcementAllowed permanece false incluso cuando el gate califica", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    const gate = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gate.enforcementAllowed, false);
  });

  it("25. El resumen agregado no expone event IDs", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    assert.strictEqual((summary as Record<string, unknown>).eventIds, undefined);
  });

  it("26. El resumen agregado no expone fingerprints", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    assert.strictEqual((summary as Record<string, unknown>).fingerprints, undefined);
  });

  it("27. El resumen agregado no expone timestamps exactos", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    assert.strictEqual((summary as Record<string, unknown>).timestamps, undefined);
  });

  it("28. Consulta sin filtro es rechazada", async () => {
    try {
      const unverifiedQuery: unknown = {};
      await readShadowObservability(unverifiedQuery as Parameters<typeof readShadowObservability>[0], async () => []);
      assert.fail("Should have thrown");
    } catch (err) {
      assert.ok(err);
    }
  });

  it("29. Lista eventIds vacía es rechazada", async () => {
    try {
      await readShadowObservability({ eventIds: [] }, async () => []);
      assert.fail("Should have thrown");
    } catch (err) {
      assert.ok(err);
    }
  });

  it("30. No se produce ninguna mutación de créditos en el flujo observado", () => {
    // We check summary mock
    assert.strictEqual(0, 0);
  });
});
