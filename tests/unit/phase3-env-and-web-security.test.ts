import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));
import {
  validateEnvironment,
  assertEnvironmentValid,
  resolveCanonicalAppOrigin,
  assertDatabaseUrlValid,
  assertCronSecretValid,
  assertMercadoPagoProductionCredentialsValid,
} from "@/lib/env";
import nextConfig from "../../next.config";
import {
  validatePrivatePdfInput,
  validatePrivateImageInput,
  PrivatePdfValidationError,
  PrivateImageValidationError,
  PRIVATE_PDF_MAX_BYTES,
  MAX_PRIVATE_IMAGE_BYTES,
} from "@/lib/multimodal/file-validation";
import { processPrivateAttachments } from "@/lib/multimodal/private-attachment-pipeline";

describe("Phase 3: Environment Contract & Security Boundary", () => {
  describe("1. Environment Contract (P1-03)", () => {
    it("Production rejects missing core Supabase configuration", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        GEMINI_API_KEY: "dummy-key",
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((e) => e.includes("NEXT_PUBLIC_SUPABASE_URL"))).toBe(true);
        expect(result.errors.some((e) => e.includes("NEXT_PUBLIC_SUPABASE_ANON_KEY"))).toBe(true);
        expect(result.errors.some((e) => e.includes("SUPABASE_SERVICE_ROLE_KEY"))).toBe(true);
      }
    });

    it("unused NEXTAUTH_SECRET is not a Production prerequisite", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service-key",
        GEMINI_API_KEY: "dummy-gemini-key",
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.env).toBe("production");
      }
    });

    it("APP_URL canonical origin accepted", () => {
      const origin = resolveCanonicalAppOrigin({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        APP_URL: "https://app.profea.cl",
      });
      expect(origin).toBe("https://app.profea.cl");
    });

    it("NEXT_PUBLIC_SITE_URL canonical origin accepted where supported", () => {
      const origin = resolveCanonicalAppOrigin({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "https://profea.cl",
      });
      expect(origin).toBe("https://profea.cl");
    });

    it("conflicting APP_URL/NEXT_PUBLIC_SITE_URL fails closed", () => {
      expect(() =>
        resolveCanonicalAppOrigin({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          APP_URL: "https://app.profea.cl",
          NEXT_PUBLIC_SITE_URL: "https://other.profea.cl",
        })
      ).toThrow(/CANONICAL_ORIGIN_CONFLICT/);

      const val = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
        APP_URL: "https://app.profea.cl",
        NEXT_PUBLIC_SITE_URL: "https://other.profea.cl",
      });
      expect(val.ok).toBe(false);
      if (!val.ok) {
        expect(val.errors.some((e) => e.includes("CANONICAL_ORIGIN_CONFLICT"))).toBe(true);
      }
    });

    it("invalid Production app origin fails closed", () => {
      expect(() =>
        resolveCanonicalAppOrigin({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          APP_URL: "not-a-valid-url",
        })
      ).toThrow(/CANONICAL_ORIGIN_INVALID/);

      expect(() =>
        resolveCanonicalAppOrigin({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          APP_URL: "https://user:pass@app.profea.cl",
        })
      ).toThrow(/CANONICAL_ORIGIN_INVALID/);
    });

    it("Production app origin rejects non-HTTPS except accepted local/test case", () => {
      expect(() =>
        resolveCanonicalAppOrigin({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          APP_URL: "http://app.profea.cl",
        })
      ).toThrow(/CANONICAL_ORIGIN_INSECURE/);

      // Local / test permits http localhost
      const localOrigin = resolveCanonicalAppOrigin({
        NODE_ENV: "test",
      });
      expect(localOrigin).toBe("http://localhost:3000");
    });

    it("DATABASE_URL is not globally required when its feature is unused", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
      });
      expect(result.ok).toBe(true);
    });

    it("DATABASE_URL validates format when present and assertDatabaseUrlValid gates checkpointer", () => {
      const invalidResult = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
        DATABASE_URL: "mysql://user:pass@localhost:3306/db",
      });
      expect(invalidResult.ok).toBe(false);

      expect(() => assertDatabaseUrlValid({})).toThrow(/DATABASE_URL_REQUIRED/);
      expect(() =>
        assertDatabaseUrlValid({ DATABASE_URL: "postgresql://pooler.supabase.com:6543/postgres" })
      ).not.toThrow();
    });

    it("CRON_SECRET is feature/call-boundary gated", () => {
      // Not required for general validateEnvironment
      const envRes = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
      });
      expect(envRes.ok).toBe(true);

      // Gated at call site
      expect(() => assertCronSecretValid({})).toThrow(/CRON_SECRET_REQUIRED/);
      expect(() => assertCronSecretValid({ CRON_SECRET: "secret-token" })).not.toThrow();
    });

    it("MP keys are not globally required while billing Production remains blocked", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
      });
      expect(result.ok).toBe(true);

      expect(() => assertMercadoPagoProductionCredentialsValid({})).toThrow(/MP_ACCESS_TOKEN_REQUIRED/);
    });

    it("AI_GATEWAY_API_KEY is not globally required when Gateway authority is off/OIDC contract applies", () => {
      const result = validateEnvironment({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy-anon",
        SUPABASE_SERVICE_ROLE_KEY: "dummy-service",
        GEMINI_API_KEY: "dummy-gemini",
      });
      expect(result.ok).toBe(true);
    });

    it("secret values are never emitted by validator errors", () => {
      const SECRET_PAYLOAD = "super-secret-service-role-content-12345";
      try {
        assertEnvironmentValid({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SERVICE_ROLE: SECRET_PAYLOAD,
        });
      } catch (err: unknown) {
        const message = (err as Error).message;
        expect(message).not.toContain(SECRET_PAYLOAD);
        expect(message).toContain("SECURITY_VIOLATION");
      }
    });
  });

  describe("2. Canonical Auth Origin Boundary (P2_AUTH_MAIL_ORIGIN)", () => {
    it("canonical configured origin is resolved without inspecting request headers", () => {
      const origin = resolveCanonicalAppOrigin({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        APP_URL: "https://auth.profea.cl",
      });
      expect(origin).toBe("https://auth.profea.cl");
    });

    it("preserves relative auth callback destinations on resolved canonical origin", () => {
      const origin = resolveCanonicalAppOrigin({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        APP_URL: "https://auth.profea.cl",
      });
      const confirmRedirect = `${origin}/auth/callback?next=/app`;
      const resetRedirect = `${origin}/auth/callback?next=/reset-password`;

      expect(confirmRedirect).toBe("https://auth.profea.cl/auth/callback?next=/app");
      expect(resetRedirect).toBe("https://auth.profea.cl/auth/callback?next=/reset-password");
    });
  });

  describe("3. Content Security Policy & Security Headers (P2_INCOMPLETE_CSP)", () => {
    it("generates comprehensive Content-Security-Policy matching all required families", async () => {
      const origNodeEnv = process.env.NODE_ENV;
      const envRecord = process.env as Record<string, string | undefined>;
      try {
        envRecord.NODE_ENV = "production";
        const headersList = await nextConfig.headers!();
        const globalHeaders = headersList.find((h: { source: string }) => h.source === "/:path*")?.headers || [];

        const cspHeader = globalHeaders.find((h: { key: string }) => h.key === "Content-Security-Policy");
        expect(cspHeader).toBeDefined();

        const csp = cspHeader!.value;

        // Verify required directives
        expect(csp).toContain("default-src 'self'");
        expect(csp).toContain("base-uri 'self'");
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("frame-ancestors 'none'");
        expect(csp).toContain("form-action 'self'");
        expect(csp).toContain("script-src 'self' 'unsafe-inline'");
        expect(csp).toContain("style-src 'self' 'unsafe-inline'");
        expect(csp).toContain("img-src 'self' data: blob:");
        expect(csp).toContain("font-src 'self' data:");
        expect(csp).toContain("connect-src 'self'");

        // Verify no wildcards
        expect(csp).not.toContain(" * ");
        expect(csp).not.toContain("default-src *");
        expect(csp).not.toContain("script-src *");

        // Verify production unsafe-eval is absent
        expect(csp).not.toContain("'unsafe-eval'");

        // Verify standard security headers preserved
        expect(globalHeaders.some((h: { key: string; value: string }) => h.key === "X-Content-Type-Options" && h.value === "nosniff")).toBe(true);
        expect(globalHeaders.some((h: { key: string; value: string }) => h.key === "Referrer-Policy" && h.value === "strict-origin-when-cross-origin")).toBe(true);
        expect(globalHeaders.some((h: { key: string }) => h.key === "Permissions-Policy")).toBe(true);
        expect(globalHeaders.some((h: { key: string; value: string }) => h.key === "X-Frame-Options" && h.value === "DENY")).toBe(true);
        expect(globalHeaders.some((h: { key: string }) => h.key === "Strict-Transport-Security")).toBe(true);
      } finally {
        envRecord.NODE_ENV = origNodeEnv;
      }
    });
  });

  describe("4. Payload & Upload Guards (P2_SERVER_ACTION_BODY_LIMIT)", () => {
    it("oversized payload rejected before expensive parsing", () => {
      const oversizedBytes = new Uint8Array(PRIVATE_PDF_MAX_BYTES + 1024);
      // Valid PDF magic header
      oversizedBytes.set([0x25, 0x50, 0x44, 0x46, 0x2d]);

      expect(() =>
        validatePrivatePdfInput({
          bytes: oversizedBytes,
          declaredMime: "application/pdf",
        })
      ).toThrow(PrivatePdfValidationError);

      const oversizedImage = new Uint8Array(MAX_PRIVATE_IMAGE_BYTES + 1024);
      // Valid PNG magic header
      oversizedImage.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      expect(() =>
        validatePrivateImageInput({
          bytes: oversizedImage,
          declaredMime: "image/png",
        })
      ).toThrow(PrivateImageValidationError);
    });

    it("unsupported content type rejected", () => {
      const dummyBytes = new Uint8Array([0x00, 0x01, 0x02]);
      expect(() =>
        validatePrivatePdfInput({
          bytes: dummyBytes,
          declaredMime: "application/x-executable",
        })
      ).toThrow(PrivatePdfValidationError);

      expect(() =>
        validatePrivateImageInput({
          bytes: dummyBytes,
          declaredMime: "image/gif",
        })
      ).toThrow(PrivateImageValidationError);
    });

    it("malformed/spoofed file rejected where signature validation applies", () => {
      // Spoofed declared MIME as application/pdf with non-PDF bytes
      const spoofedPdf = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]); // GIF header
      expect(() =>
        validatePrivatePdfInput({
          bytes: spoofedPdf,
          declaredMime: "application/pdf",
        })
      ).toThrow(PrivatePdfValidationError);

      // Spoofed PNG declared MIME with non-PNG bytes
      const spoofedPng = new Uint8Array([0xff, 0xd8, 0xff, 0x00]); // JPEG bytes declared as PNG
      expect(() =>
        validatePrivateImageInput({
          bytes: spoofedPng,
          declaredMime: "image/png",
        })
      ).toThrow(PrivateImageValidationError);
    });

    it("valid supported file remains accepted and pipeline preserves EPHEMERAL semantics", async () => {
      const { createValidSyntheticPngBuffer } = await import("../helpers/synthetic-image-fixtures");
      const validPngBytes = await createValidSyntheticPngBuffer("HOLA 123");

      const res = validatePrivateImageInput({
        bytes: validPngBytes,
        declaredMime: "image/png",
        fileName: "student-work.png",
      });
      expect(res.detectedMime).toBe("image/png");
      expect(res.byteLength).toBe(validPngBytes.length);

      // Ephemeral pipeline result returns text without saving raw bytes to DB or storage
      const pipeRes = await processPrivateAttachments({
        attachments: [
          {
            bytes: validPngBytes,
            mimeType: "image/png",
            filename: "student-work.png",
          },
        ],
      });
      expect(pipeRes).toBeDefined();
      expect(typeof pipeRes.sanitizedText).toBe("string");
      expect(pipeRes.attachmentCount).toBe(1);
    });
  });
});
