/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Architecture Invariants — Real Benchmark Execution Foundation
 */

import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

describe("AIORCH-ECO-P2: Execution Foundation Architecture Invariants", () => {
  const projectRoot = path.resolve(__dirname, "../../");

  it("1. Benchmark execution adapter does NOT import provider SDKs directly", () => {
    const adapterPath = path.join(
      projectRoot,
      "src/lib/ai-orchestrator-economics/benchmark/gateway-adapter.ts"
    );
    const content = fs.readFileSync(adapterPath, "utf-8");

    expect(content).not.toContain("@google/genai");
    expect(content).not.toContain("@anthropic-ai/sdk");
    expect(content).not.toContain("openai");
    expect(content).toContain("runAiGateway");
  });

  it("2. Benchmark execution adapter explicitly sets trafficClass = 'BENCHMARK'", () => {
    const adapterPath = path.join(
      projectRoot,
      "src/lib/ai-orchestrator-economics/benchmark/gateway-adapter.ts"
    );
    const content = fs.readFileSync(adapterPath, "utf-8");

    expect(content).toContain('trafficClass: "BENCHMARK"');
  });

  it("3. Product callers default to trafficClass = 'PRODUCT' without field", () => {
    const gatewayPath = path.join(projectRoot, "src/lib/ai/provider-gateway.ts");
    const gatewayContent = fs.readFileSync(gatewayPath, "utf-8");

    expect(gatewayContent).toContain('trafficClass: request.trafficClass || "PRODUCT"');

    const metricsPath = path.join(projectRoot, "src/lib/ai/ai-metrics-persistence.ts");
    const metricsContent = fs.readFileSync(metricsPath, "utf-8");

    expect(metricsContent).toContain('traffic_class: input.trafficClass || input.metrics.trafficClass || "PRODUCT"');
  });

  it("4. Benchmark persistence uses dedicated run events and does NOT reuse routing audit table", () => {
    const persistencePath = path.join(
      projectRoot,
      "src/lib/ai-orchestrator-economics/benchmark/persistence.ts"
    );
    const content = fs.readFileSync(persistencePath, "utf-8");

    expect(content).not.toContain("ai_routing_audit_events");
    expect(content).toContain("ai_model_benchmark_runs");
    expect(content).toContain("ai_model_benchmark_run_events");
    expect(content).toContain("ai_model_benchmark_case_results");
  });

  it("5. Pre-dispatch guard enforces exact P1 candidate and registry version resolution", () => {
    const guardPath = path.join(
      projectRoot,
      "src/lib/ai-orchestrator-economics/benchmark/pre-dispatch-guard.ts"
    );
    const content = fs.readFileSync(guardPath, "utf-8");

    expect(content).toContain("getCandidateById");
    expect(content).toContain("getRegistryVersionById");
    expect(content).toContain("getCapabilityProfileById");
    expect(content).toContain("CAPABILITY_GATE_FAILED");
    expect(content).toContain("UNREGISTERED_CANDIDATE");
  });
});
