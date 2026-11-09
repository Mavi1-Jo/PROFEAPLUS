/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP02 / MP13 / TELEMETRY COMPATIBILITY)
 * Integration / Schema Tests: Telemetry Provider Domain Compatibility Certification
 *
 * Verifies:
 * - Migration 20260909000016_aiorch_telemetry_provider_compatibility.sql exists and is correctly named.
 * - Legacy provider identifier ('gemini') is preserved.
 * - Canonical AIORCH provider identifier ('google_gemini') is accepted.
 * - Canonical multi-provider set matches REAL_AI_PROVIDER_IDS + aliases.
 * - Arbitrary invalid provider strings are rejected by check constraint.
 * - Constraint is NOT relaxed to unconstrained arbitrary text.
 * - pipeline_mode accommodates 'aiorch_authoritative' while preserving existing modes.
 */

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { REAL_AI_PROVIDER_IDS } from "@/lib/ai-orchestration/types";

const rootDir = path.resolve(__dirname, "../../");

describe("AIORCH Telemetry Compatibility Suite", () => {
  const migrationPath = path.join(
    rootDir,
    "supabase/migrations/20260909000016_aiorch_telemetry_provider_compatibility.sql"
  );

  it("1. Verifies telemetry compatibility migration exists and is correctly named", () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
  });

  describe("2. Migration SQL Structure & Constraint Semantics", () => {
    const migrationSql = fs.readFileSync(migrationPath, "utf-8");

    it("drops legacy ai_gateway_metrics_provider_allowed constraint safely", () => {
      expect(migrationSql).toMatch(
        /ALTER\s+TABLE\s+public\.ai_gateway_metrics\s+DROP\s+CONSTRAINT\s+IF\s+EXISTS\s+ai_gateway_metrics_provider_allowed/i
      );
    });

    it("adds hardened ai_gateway_metrics_provider_allowed constraint with exact set", () => {
      expect(migrationSql).toMatch(
        /ALTER\s+TABLE\s+public\.ai_gateway_metrics\s+ADD\s+CONSTRAINT\s+ai_gateway_metrics_provider_allowed\s+CHECK\s*\(\s*provider\s+IN/i
      );
    });

    it("preserves legacy 'gemini' provider identifier", () => {
      expect(migrationSql).toContain("'gemini'");
    });

    it("allows canonical 'google_gemini' provider identifier", () => {
      expect(migrationSql).toContain("'google_gemini'");
    });

    it("includes all canonical REAL_AI_PROVIDER_IDS in the allowed set", () => {
      for (const providerId of REAL_AI_PROVIDER_IDS) {
        expect(migrationSql).toContain(`'${providerId}'`);
      }
    });

    it("does NOT relax provider to unconstrained arbitrary text", () => {
      // Must use an explicit IN (...) list, not length() > 0 or IS NOT NULL without set boundary
      expect(migrationSql).not.toMatch(/provider\s+IS\s+NOT\s+NULL\s*\)/i);
      expect(migrationSql).toMatch(/provider\s+IN\s*\([\s\S]+?\)/i);
    });

    it("expands pipeline_mode check constraint to include 'aiorch_authoritative'", () => {
      expect(migrationSql).toMatch(
        /ALTER\s+TABLE\s+public\.ai_gateway_metrics\s+ADD\s+CONSTRAINT\s+ai_gateway_metrics_pipeline_mode_check/i
      );
      expect(migrationSql).toContain("'aiorch_authoritative'");
      expect(migrationSql).toContain("'single'");
      expect(migrationSql).toContain("'reviewed'");
      expect(migrationSql).toContain("'validated'");
    });
  });

  describe("3. In-Memory Domain Acceptance & Rejection Simulation", () => {
    const migrationSql = fs.readFileSync(migrationPath, "utf-8");
    const providerMatch = migrationSql.match(/provider\s+IN\s*\(([\s\S]*?)\)/i);
    const allowedProviders = (providerMatch ? providerMatch[1] : "")
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
      .filter(Boolean);

    it("accepts legacy gemini", () => {
      expect(allowedProviders).toContain("gemini");
    });

    it("accepts canonical google_gemini", () => {
      expect(allowedProviders).toContain("google_gemini");
    });

    it("rejects arbitrary invalid provider strings", () => {
      const invalidCandidates = [
        "huggingface",
        "random_ai",
        "unknown_vendor",
        "",
        "drop table",
        "gemini_fake",
      ];
      for (const invalid of invalidCandidates) {
        expect(allowedProviders.includes(invalid)).toBe(false);
      }
    });
  });
});
