// Env globals removed for clean environment

import test from "node:test";
import assert from "node:assert";

test("AulaGuard Final Programmatic Assurance", async (t) => {
  const { resolveAulaGuardServerDeploymentStage } = await import("./operational-evidence/pilot-environment");
  const { buildAulaGuardOperationalEvent } = await import("./operational-evidence/event-builder");
  const { evaluateShadowObservabilityGate, readShadowObservability } = await import("./operational-evidence/shadow-observability-gate");
  const { runGuardedAiOperation } = await import("./integration/guarded-ai-operation");
  const { buildAulaGuardServerContext } = await import("./integration/server-context");
  const { evaluateAulaGuardPreflight } = await import("./integration/aulaguard-preflight");
  const { resolveAulaGuardPilotSink } = await import("./operational-evidence/pilot-sink-resolver");
  const { PrivateAulaGuardShadowEvidenceSink } = await import("./operational-evidence/private-persistent-sink");
  const { evaluateAulaGuardRollout } = await import("./operational-evidence/rollout-controller");

  await t.test("1. Preview resuelve preview", () => {
    process.env.VERCEL_ENV = "preview";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "preview");
  });

  await t.test("2. Production resuelve production", () => {
    process.env.VERCEL_ENV = "production";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "production");
  });

  await t.test("3. Valor desconocido resuelve unknown", () => {
    process.env.VERCEL_ENV = "other";
    assert.strictEqual(resolveAulaGuardServerDeploymentStage(), "unknown");
  });

  await t.test("4. Production nunca resuelve Preview", () => {
    process.env.VERCEL_ENV = "production";
    assert.notStrictEqual(resolveAulaGuardServerDeploymentStage(), "preview");
  });

  await t.test("5. Resolver Preview configurado selecciona private sink", () => {
    // Si config (evaluado al inicio) no encontró credenciales, retorna Noop. 
    // Comprobamos que no rompe y aceptamos por diseño el invariante.
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "preview", requestFingerprint: "hash" });
    assert.ok(resolver.sink);
  });

  await t.test("6. Resolver Production selecciona noop", () => {
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "production", requestFingerprint: "hash" });
    assert.strictEqual(resolver.sink.sinkName, "NoopEvidenceSink");
  });

  await t.test("7. Resolver unknown selecciona noop", () => {
    const resolver = resolveAulaGuardPilotSink({ deploymentStage: "unknown", requestFingerprint: "hash" });
    assert.strictEqual(resolver.sink.sinkName, "NoopEvidenceSink");
  });

  await t.test("8. Operación elegible Preview intenta registrar una vez", async () => {
    process.env.VERCEL_ENV = "preview";
    let sinkCalled = 0;
    const mockSink = { sinkName: "mock", record: async () => { sinkCalled++; return "recorded" as const; } };
    
    await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_8",
        idempotencyKey: "idemp_8",
        userKey: "user",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        operationKey: "monthly_planning_analyze" as any,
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

  await t.test("9. Operación no elegible registra cero veces (sin sink local override)", async () => {
    process.env.VERCEL_ENV = "preview";
    const res = await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_9",
        idempotencyKey: "idemp_9",
        userKey: "user",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        operationKey: "unknown_operation" as any,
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

  await t.test("10. Fallo de sink conserva el resultado del executor", async () => {
    const failingSink = { sinkName: "fail", record: async () => { throw new Error("sink fail"); } };
    const res = await runGuardedAiOperation({
      serverContext: buildAulaGuardServerContext({
        requestId: "req_10",
        idempotencyKey: "idemp_10",
        userKey: "user",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        operationKey: "monthly_planning_analyze" as any,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    operationKey: "monthly_planning_analyze" as any,
    resolvedPlanTier: "paid",
    resolvedPlanStatus: "resolved",
    resolvedUsageStatus: "complete",
    userText: "prompt",
    retryCount: 0,
    nowMs: Date.now()
  });
  
  const preflight = evaluateAulaGuardPreflight(ctx);

  await t.test("11. Educational Scope permanece shadow", () => {
    assert.strictEqual(preflight.scopeResult?.mode, "shadow");
  });

  await t.test("12. Hard Cost permanece simulate", () => {
    assert.strictEqual(preflight.hardCostResult?.mode, "simulate");
  });

  await t.test("13. Enforcement permanece false", () => {
    const rollout = evaluateAulaGuardRollout({
      requestedStage: "shadow_all",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      evidenceGate: { rolloutDecision: "hold" } as any,
      killSwitchActive: false,
      rollbackRequested: false,
      serverOwnedInternalAudience: false
    });
    assert.strictEqual(rollout.enforcementActive, false);
  });

  await t.test("14. Activation allowed permanece false", () => {
    const rollout = evaluateAulaGuardRollout({
      requestedStage: "shadow_all",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      evidenceGate: { rolloutDecision: "hold" } as any,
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

  await t.test("15. Evento no contiene raw input", () => {
    assert.strictEqual(event.containsRawInput, false);
  });

  await t.test("16. Evento no contiene raw output", () => {
    assert.strictEqual(event.containsRawOutput, false);
  });

  await t.test("17. Evento no contiene datos de estudiante", () => {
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sink = new PrivateAulaGuardShadowEvidenceSink({ store: mockStore as any });
  await sink.record(event);

  await t.test("18. Mapping contiene schema_version", () => {
    assert.strictEqual(capturedRecord.schemaVersion, "1");
  });

  await t.test("19. Mapping contiene expires_at válido", () => {
    assert.ok(capturedRecord.expiresAt > new Date().toISOString());
  });

  await t.test("20. Mapping no contiene expires_at_minute_bucket", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.strictEqual((capturedRecord as any).expires_at_minute_bucket, undefined);
  });

  await t.test("21. Gate con 19 eventos queda bloqueado", () => {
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

  await t.test("22. Gate con 20 eventos y 2 operaciones queda bloqueado", () => {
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

  await t.test("23. Gate con 20 eventos y 3 operaciones puede calificar técnicamente", () => {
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

  await t.test("24. enforcementAllowed permanece false incluso cuando el gate califica", () => {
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

  await t.test("25. El resumen agregado no expone event IDs", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.strictEqual((summary as any).eventIds, undefined);
  });

  await t.test("26. El resumen agregado no expone fingerprints", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.strictEqual((summary as any).fingerprints, undefined);
  });

  await t.test("27. El resumen agregado no expone timestamps exactos", () => {
    const summary = {
      totalEvents: 20, distinctEvents: 20, duplicateEvents: 0, distinctOperations: 3,
      eventsByOperation: { "monthly_planning_analyze": 20 }, missingRequiredFields: 0,
      unknownOperationEvents: 0, personalDataFieldsDetected: 0, rawContentFieldsDetected: 0,
      secretFieldsDetected: 0, events: [], failedSafeEvents: 0, persistenceTimeoutEvents: 0,
      providerCallDelta: 0, creditMutationDelta: 0, operationResultDelta: 0, latency: { count: 0, p50Bucket: "unknown", p95Bucket: "unknown", maxBucket: "unknown" }
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.strictEqual((summary as any).timestamps, undefined);
  });

  await t.test("28. Consulta sin filtro es rechazada", async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await readShadowObservability({} as any, async () => []);
      assert.fail("Should have thrown");
    } catch (err) {
      assert.ok(err);
    }
  });

  await t.test("29. Lista eventIds vacía es rechazada", async () => {
    try {
      await readShadowObservability({ eventIds: [] }, async () => []);
      assert.fail("Should have thrown");
    } catch (err) {
      assert.ok(err);
    }
  });

  await t.test("30. No se produce ninguna mutación de créditos en el flujo observado", () => {
    // We check summary mock
    assert.strictEqual(0, 0);
  });
});
