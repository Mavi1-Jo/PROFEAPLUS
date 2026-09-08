import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { derivePhysicalBenchmarkRoutingKeys } from "@/lib/ai-orchestrator-economics/benchmark/routing-keys";

describe("AIORCH-ECO-P1 Architecture: Registry & Routing Invariants", () => {
  const registryDir = path.resolve(__dirname, "../../src/lib/ai-orchestrator-economics/registry");

  it("verifies P1 registry modules do not import direct provider SDKs", () => {
    const files = fs.readdirSync(registryDir).filter((f) => f.endsWith(".ts"));
    const forbiddenImports = ["@google/genai", "@google/generative-ai", "openai", "@anthropic-ai/sdk"];

    for (const file of files) {
      const content = fs.readFileSync(path.join(registryDir, file), "utf-8");
      for (const forbidden of forbiddenImports) {
        expect(content.includes(forbidden)).toBe(false);
      }
    }
  });

  it("verifies P1 registry does not modify or re-export live Product model selection", () => {
    const modelsFile = path.resolve(__dirname, "../../src/lib/ai/models.ts");
    const content = fs.readFileSync(modelsFile, "utf-8");
    expect(content.includes("ai_model_routing_assignments")).toBe(false);
    expect(content.includes("RoutingRepository")).toBe(false);
  });

  it("verifies current routing denominator is 78 without eternal hardcoded SQL enum", () => {
    const keys = derivePhysicalBenchmarkRoutingKeys();
    expect(keys.length).toBe(78);

    const migrationFile = path.resolve(
      __dirname,
      "../../supabase/migrations/20260907000001_aiorch_eco_p1_model_registry.sql"
    );
    const sqlContent = fs.readFileSync(migrationFile, "utf-8");
    // SQL migration must not hardcode an eternal 78-value enum
    expect(sqlContent.includes("CREATE TYPE routing_decision_key_enum")).toBe(false);
  });

  it("verifies candidate repository exposes zero UPDATE or DELETE methods", async () => {
    const candidateRepoModule = await import(
      "@/lib/ai-orchestrator-economics/registry/candidate-repository"
    );
    const repoPrototype = candidateRepoModule.CandidateRepository.prototype;

    const methodNames = Object.getOwnPropertyNames(repoPrototype);
    for (const name of methodNames) {
      expect(name.toLowerCase().startsWith("update")).toBe(false);
      expect(name.toLowerCase().startsWith("delete")).toBe(false);
      expect(name.toLowerCase().startsWith("remove")).toBe(false);
    }
  });

  it("verifies routing repository exposes zero UPDATE or DELETE methods", async () => {
    const routingRepoModule = await import(
      "@/lib/ai-orchestrator-economics/registry/routing-repository"
    );
    const repoPrototype = routingRepoModule.RoutingRepository.prototype;

    const methodNames = Object.getOwnPropertyNames(repoPrototype);
    for (const name of methodNames) {
      expect(name.toLowerCase().startsWith("update")).toBe(false);
      expect(name.toLowerCase().startsWith("delete")).toBe(false);
      expect(name.toLowerCase().startsWith("remove")).toBe(false);
    }
  });
});
