import { describe, it, expect } from "vitest";
import {
  aggregateShadowEvidence,
  evaluateShadowObservabilityGate,
} from "@/lib/ai-orchestration/aulaguard/operational-evidence/shadow-observability-gate";

// PROFEA-95: un event_id repetido cuenta como duplicado aunque venga sin marca.
const fila = (id: string, i: number) => ({
  event_id: id,
  operation_key: ["op_a", "op_b", "op_c"][i % 3],
  duplicate_execution_suspected: false,
  contains_raw_input: false,
  contains_raw_output: false,
  contains_student_data: false,
  latency_bucket: "lt_1s",
});

describe("PROFEA-95 duplicados por event_id", () => {
  it("rechaza 20 filas con 19 identificadores", () => {
    const filas = Array.from({ length: 20 }, (_, i) => fila(`ev_${Math.min(i, 18)}`, i));
    const resumen = aggregateShadowEvidence(filas);
    expect(resumen.distinctEvents).toBe(19);
    expect(resumen.duplicateEvents).toBe(1);
    const gate = evaluateShadowObservabilityGate(resumen);
    expect(gate.qualified).toBe(false);
    expect(gate.enforcementAllowed).toBe(false);
  });
});
