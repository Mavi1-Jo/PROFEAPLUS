import { describe, it, expect } from "vitest";
import {
  detectEnvironment,
  validateEnvironment,
  assertEnvironmentValid
} from "@/lib/env";
import {
  buildAiSafeTelemetryEvent,
  validateAiSafeTelemetryEvent,
  recordAiTelemetry,
  recordAiTelemetryNoop
} from "@/lib/ai-orchestration/safe-telemetry";
import * as AiOrchestrationBarrel from "@/lib/ai-orchestration/index";
import fs from "node:fs";
import path from "node:path";

describe("Stage 09 — COMPLETION-13 Focal Integration Suite", () => {
  // ── R02: ONE CANONICAL TYPED ENVIRONMENT CONTRACT ─────────────────────────
  describe("R02: Environment Contract & Fail-Fast Validation", () => {
    it("detects environment correctly from synthetic env map", () => {
      expect(detectEnvironment({ NODE_ENV: "development" })).toBe("local");
      expect(detectEnvironment({ NODE_ENV: "test" })).toBe("test");
      expect(detectEnvironment({ VERCEL_ENV: "preview" })).toBe("preview");
      expect(detectEnvironment({ PROFE_ENV: "staging" })).toBe("staging");
      expect(detectEnvironment({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe("production");
    });

    it("validates valid local configuration synthetic fixture", () => {
      const result = validateEnvironment({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://synthetic-test.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "synthetic-anon-key-12345"
      });
      expect(result.ok).toBe(true);
      expect(result.env).toBe("local");
    });

    it("validates valid production configuration synthetic fixture", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://prod.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "prod-anon-key-abc",
        SUPABASE_SERVICE_ROLE_KEY: "prod-service-key-xyz",
        GEMINI_API_KEY: "prod-gemini-key",
        NEXTAUTH_SECRET: "prod-auth-secret"
      });
      expect(result.ok).toBe(true);
      expect(result.env).toBe("production");
    });

    it("fails fast when critical required var is missing", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        // NEXT_PUBLIC_SUPABASE_URL is missing
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "prod-anon-key-abc",
        SUPABASE_SERVICE_ROLE_KEY: "prod-service-key-xyz",
        GEMINI_API_KEY: "prod-gemini-key",
        NEXTAUTH_SECRET: "prod-auth-secret"
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some(e => e.includes("NEXT_PUBLIC_SUPABASE_URL"))).toBe(true);
      }
    });

    it("fails when URL var is malformed", () => {
      const result = validateEnvironment({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "not-a-valid-url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key"
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some(e => e.includes("Invalid URL"))).toBe(true);
      }
    });

    it("enforces Production safety: blocks staging checkout flag in production", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://prod.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "prod-anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "prod-service-key",
        GEMINI_API_KEY: "prod-gemini-key",
        NEXTAUTH_SECRET: "prod-auth-secret",
        NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT: "true" // Forbidden in prod
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some(e => e.includes("PRODUCTION_SAFETY_VIOLATION"))).toBe(true);
      }
    });

    it("enforces invariant: legacy credits cannot be reactivated by env var", () => {
      const result = validateEnvironment({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
        PROFE_ALLOW_LEGACY_CREDITS: "true" // Forbidden invariant violation
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some(e => e.includes("INVARIANT_VIOLATION"))).toBe(true);
      }
    });

    it("enforces security: service-role key must NOT be in NEXT_PUBLIC_ namespace", () => {
      const result = validateEnvironment({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
        NEXT_PUBLIC_SERVICE_ROLE_KEY: "exposed-service-key" // Forbidden security risk
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some(e => e.includes("SECURITY_VIOLATION"))).toBe(true);
      }
    });

    it("assertEnvironmentValid throws Error on invalid config", () => {
      expect(() => {
        assertEnvironmentValid({
          NODE_ENV: "production",
          VERCEL_ENV: "production"
          // Missing all required vars
        });
      }).toThrow(/PROFE_ENV_INVALID/);
    });
  });

  // ── R03: CENTRALIZED AI ORCHESTRATOR ENTRYPOINT & BYPASS ELIMINATION ─────
  describe("R03: Centralized AI Orchestrator Entrypoint & Bypass Elimination", () => {
    it("proves runAiOperation is the centralized exported entrypoint in the ai-orchestration barrel", () => {
      const barrelKeys = Object.keys(AiOrchestrationBarrel);
      expect(barrelKeys).toContain("runAiOperation");
    });

    it("proves no Server Action, API route, or UI page directly imports raw Gemini SDKs (bypass elimination)", () => {
      const repoRoot = process.cwd();
      const targetDirs = [
        path.join(repoRoot, "src", "app", "actions"),
        path.join(repoRoot, "src", "app", "api"),
        path.join(repoRoot, "src", "components")
      ];

      function scanFiles(dir: string, fileList: string[] = []): string[] {
        if (!fs.existsSync(dir)) return fileList;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            scanFiles(fullPath, fileList);
          } else if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))) {
            // Only check non-test files
            if (!entry.name.includes(".test.") && !entry.name.includes(".spec.")) {
              fileList.push(fullPath);
            }
          }
        }
        return fileList;
      }

      const invalidCallers: string[] = [];

      for (const targetDir of targetDirs) {
        const files = scanFiles(targetDir);
        for (const filePath of files) {
          const content = fs.readFileSync(filePath, "utf8");
          // Check for direct import of raw Gemini provider SDKs
          if (content.includes("@google/genai") || content.includes("@google/generative-ai")) {
            const relPath = path.relative(repoRoot, filePath);
            invalidCallers.push(relPath);
          }
        }
      }

      expect(invalidCallers).toEqual([]);
    });
  });

  // ── S18 + R04: SAFE PERSISTENT TELEMETRY ───────────────────────────────────
  describe("S18 / R04: Safe Operational Telemetry", () => {
    it("validates telemetry event and rejects sensitive/forbidden metadata keys", () => {
      const safeEvent = buildAiSafeTelemetryEvent({
        eventType: "ai_operation_completed",
        operationKey: "reports.generate",
        userTier: "paid",
        pipelineMode: "single",
        success: true,
        safetyBlocked: false,
        latencyMs: 150
      });

      const errors = validateAiSafeTelemetryEvent(safeEvent);
      expect(errors).toEqual([]);

      // Negative test with forbidden key snuck into metadata
      const unsafeEvent = {
        ...safeEvent,
        metadata: { ...safeEvent.metadata, studentEmail: "test@student.com" }
      };
      const unsafeErrors = validateAiSafeTelemetryEvent(unsafeEvent);
      expect(unsafeErrors.length).toBeGreaterThan(0);
      expect(unsafeErrors.some(e => e.includes("Metadata contains forbidden key"))).toBe(true);
    });

    it("buildAiSafeTelemetryEvent strips raw prompt and output texts", () => {
      const event = buildAiSafeTelemetryEvent({
        eventType: "ai_operation_completed",
        operationKey: "reports.generate",
        userTier: "free_trial",
        pipelineMode: "single",
        success: true,
        safetyBlocked: false,
        promptTextForHashOnly: "Sensitive prompt text",
        outputTextForHashOnly: "Sensitive output text"
      });

      const eventAsRecord = event as unknown as Record<string, unknown>;
      expect(eventAsRecord.promptTextForHashOnly).toBeUndefined();
      expect(eventAsRecord.outputTextForHashOnly).toBeUndefined();
      expect(eventAsRecord.prompt).toBeUndefined();
      expect(eventAsRecord.output).toBeUndefined();

      // Hashes must be present and bounded (< 100 chars)
      expect(typeof event.promptHash).toBe("string");
      expect(typeof event.outputHash).toBe("string");
      expect(event.promptHash!.length).toBeLessThan(100);
    });

    it("recordAiTelemetry performs non-blocking execution and validates allowlist", async () => {
      const event = buildAiSafeTelemetryEvent({
        eventType: "ai_operation_completed",
        operationKey: "monthly_planning.analyze_document",
        userTier: "paid",
        pipelineMode: "single",
        success: true,
        safetyBlocked: false,
        latencyMs: 320
      });

      // recordAiTelemetry must return a result object without throwing
      const result = await recordAiTelemetry(event);
      expect(result).toHaveProperty("recorded");
      expect(typeof result.recorded).toBe("boolean");
    });

    it("recordAiTelemetryNoop is deprecated and returns recorded: false", async () => {
      const event = buildAiSafeTelemetryEvent({
        eventType: "ai_operation_completed",
        operationKey: "reports.generate",
        userTier: "free_trial",
        pipelineMode: "single",
        success: true,
        safetyBlocked: false
      });

      const result = await recordAiTelemetryNoop(event);
      expect(result.recorded).toBe(false);
      expect(result.reason).toContain("deprecated");
    });
  });
});
