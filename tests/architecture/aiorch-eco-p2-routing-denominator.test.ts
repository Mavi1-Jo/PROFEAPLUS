import { describe, it, expect } from "vitest";
import {
  derivePhysicalBenchmarkRoutingKeys,
  OPTIMIZER_ELIGIBLE_OPERATIONS,
  SUPPORTED_AI_MODES,
  REACHABLE_STEP_ROLES,
  parseBenchmarkRoutingKey,
} from "@/lib/ai-orchestrator-economics/benchmark/routing-keys";

describe("AIORCH-ECO-P2 Architecture: Physical Routing Key Denominator", () => {
  it("derives exactly 78 physical routing keys from orchestrator topology", () => {
    const keys = derivePhysicalBenchmarkRoutingKeys();
    expect(keys.length).toBe(78);
  });

  it("covers exactly 20 optimizer-eligible operations (evaluations.* excluded)", () => {
    expect(OPTIMIZER_ELIGIBLE_OPERATIONS.length).toBe(20);
    expect(OPTIMIZER_ELIGIBLE_OPERATIONS).not.toContain("evaluations.generate");
    expect(OPTIMIZER_ELIGIBLE_OPERATIONS).not.toContain("evaluations.analyze_results");
  });

  it("uses only physically reachable roles (generator, reviewer, finalizer)", () => {
    expect(REACHABLE_STEP_ROLES).toEqual(["generator", "reviewer", "finalizer"]);

    const keys = derivePhysicalBenchmarkRoutingKeys();
    for (const key of keys) {
      const parts = key.split(":");
      expect(parts.length).toBe(3);
      const [op, mode, role] = parts;
      expect(OPTIMIZER_ELIGIBLE_OPERATIONS).toContain(op);
      expect(SUPPORTED_AI_MODES).toContain(mode);
      expect(REACHABLE_STEP_ROLES).toContain(role);
    }
  });

  it("validates routing keys correctly and rejects unphysical/unreachable keys", () => {
    // Valid single-shot key
    expect(parseBenchmarkRoutingKey("messages.generate:ahorro:generator").valid).toBe(true);

    // Valid multi-step key in completo
    expect(parseBenchmarkRoutingKey("reports.generate:completo:finalizer").valid).toBe(true);

    // Unreachable role for single-shot operation in ahorro
    expect(parseBenchmarkRoutingKey("messages.generate:ahorro:reviewer").valid).toBe(false);

    // Unreachable role for multi-step operation in ahorro
    expect(parseBenchmarkRoutingKey("reports.generate:ahorro:finalizer").valid).toBe(false);

    // Excluded operation
    expect(parseBenchmarkRoutingKey("evaluations.generate:standard:generator").valid).toBe(false);

    // Nonexistent role
    expect(parseBenchmarkRoutingKey("reports.generate:standard:validator").valid).toBe(false);
  });
});
