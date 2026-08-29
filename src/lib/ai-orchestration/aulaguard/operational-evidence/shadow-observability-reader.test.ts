import { describe, it as test } from "vitest";
import assert from "node:assert";
import {
  evaluateShadowObservabilityGate,
  aggregateShadowEvidence,
  readShadowObservability,
  AggregationRow
} from "./shadow-observability-gate";

describe("Shadow Observability Reader and Gate", () => {
  const mockFetchRows = async (columns: string, eventIds: readonly string[]): Promise<readonly Partial<AggregationRow>[]> => {
    return eventIds.map((id, index) => ({
      event_id: id,
      operation_key: index % 3 === 0 ? "op1" : index % 3 === 1 ? "op2" : "op3",
      duplicate_execution_suspected: false,
      contains_raw_input: false,
      contains_raw_output: false,
      contains_student_data: false,
      latency_bucket: "100ms-500ms"
    }));
  };

  test("synthetic proof success with 20 valid events", async () => {
    const eventIds = Array.from({ length: 20 }, (_, i) => `evt_${i}`);
    const summary = await readShadowObservability({ eventIds }, mockFetchRows);
    
    assert.strictEqual(summary.totalEvents, 20);
    assert.strictEqual(summary.distinctEvents, 20);
    assert.strictEqual(summary.distinctOperations, 3);
    assert.strictEqual(summary.duplicateEvents, 0);

    const gate = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gate.qualified, true);
    assert.strictEqual(gate.syntheticQualification, true);
    assert.strictEqual(gate.enforcementAllowed, false);
    assert.strictEqual(gate.blockers.length, 0);
  });

  test("blocks if events < 20 for synthetic qualification", async () => {
    const eventIds = Array.from({ length: 19 }, (_, i) => `evt_${i}`);
    const summary = await readShadowObservability({ eventIds }, mockFetchRows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Insufficient events")), true);
  });

  test("blocks if distinct operations < 3 for synthetic qualification", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 2 === 0 ? "op1" : "op2",
      duplicate_execution_suspected: false,
      contains_raw_input: false,
      contains_raw_output: false,
      contains_student_data: false,
      latency_bucket: "100ms-500ms"
    }));
    
    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Insufficient operations")), true);
  });

  test("blocks if events < 20 for real evaluation", () => {
    const rows = Array.from({ length: 19 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
    }));
    
    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, false);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Insufficient events")), true);
  });

  test("blocks if distinct operations < 3 for real evaluation", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 2 === 0 ? "op1" : "op2",
    }));
    
    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, false);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Insufficient operations")), true);
  });

  test("real evaluation success with 20 events and 3 operations", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
    }));
    
    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, false);
    
    assert.strictEqual(gate.qualified, true);
    assert.strictEqual(gate.enforcementAllowed, false);
    assert.strictEqual(gate.blockers.length, 0);
  });

  test("blocks on duplicates", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
      duplicate_execution_suspected: i === 5,
      contains_raw_input: false,
      contains_raw_output: false,
      contains_student_data: false,
      latency_bucket: "100ms-500ms"
    }));

    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Duplicates detected")), true);
  });

  test("blocks on missing fields", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: i === 5 ? undefined : `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
    }));

    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Missing fields detected")), true);
  });

  test("blocks on unknown operations", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i === 5 ? "unknown" : (i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3"),
    }));

    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Unknown operations detected")), true);
  });

  test("blocks on PII detected", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
      contains_student_data: i === 5,
    }));

    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("PII detected")), true);
  });

  test("blocks on raw content detected", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
      contains_raw_input: i === 5,
    }));

    const summary = aggregateShadowEvidence(rows);
    const gate = evaluateShadowObservabilityGate(summary, true);
    
    assert.strictEqual(gate.qualified, false);
    assert.strictEqual(gate.blockers.some(b => b.includes("Raw content detected")), true);
  });

  test("enforcementAllowed is always false", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      event_id: `evt_${i}`,
      operation_key: i % 3 === 0 ? "op1" : i % 3 === 1 ? "op2" : "op3",
    }));

    const summary = aggregateShadowEvidence(rows);
    
    // Synthetic
    const gateSync = evaluateShadowObservabilityGate(summary, true);
    assert.strictEqual(gateSync.enforcementAllowed, false);

    // Non-synthetic
    const gateNonSync = evaluateShadowObservabilityGate(summary, false);
    assert.strictEqual(gateNonSync.enforcementAllowed, false);
  });

  test("query without eventIds rejects", async () => {
    await assert.rejects(
      async () => {
        await readShadowObservability({}, mockFetchRows);
      },
      (err: Error) => err.message.includes("eventIds filter are rejected")
    );
  });

  test("result does not expose complete rows", () => {
    const rows = [{ event_id: "e1", operation_key: "op1" }];
    const summary = aggregateShadowEvidence(rows);
    assert.strictEqual((summary as unknown as Record<string, unknown>).eventIds, undefined);
    assert.strictEqual((summary as unknown as Record<string, unknown>).rows, undefined);
  });
});
