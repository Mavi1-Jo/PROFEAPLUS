import { describe, it, expect, afterEach } from "vitest";
import nextConfig from "../../next.config";

describe("PA08 — Completion 11 Security Headers Architecture", () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
  });

  it("1. Global route matcher '/:path*' is configured for security headers", async () => {
    expect(nextConfig.headers).toBeDefined();
    const headerConfigs = await nextConfig.headers!();
    expect(Array.isArray(headerConfigs)).toBe(true);
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    expect(globalConfig).toBeDefined();
    expect(Array.isArray(globalConfig!.headers)).toBe(true);
  });

  it("2. X-Content-Type-Options is exactly 'nosniff'", async () => {
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const nosniff = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "x-content-type-options"
    );
    expect(nosniff).toBeDefined();
    expect(nosniff!.value).toBe("nosniff");
  });

  it("3. Referrer-Policy is securely configured to 'strict-origin-when-cross-origin'", async () => {
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const refPolicy = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "referrer-policy"
    );
    expect(refPolicy).toBeDefined();
    expect(refPolicy!.value).toBe("strict-origin-when-cross-origin");
  });

  it("4. Permissions-Policy disables camera, microphone, and geolocation", async () => {
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const permPolicy = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "permissions-policy"
    );
    expect(permPolicy).toBeDefined();
    expect(permPolicy!.value).toContain("camera=()");
    expect(permPolicy!.value).toContain("microphone=()");
    expect(permPolicy!.value).toContain("geolocation=()");
    // Verify clipboard is NOT disabled
    expect(permPolicy!.value).not.toContain("clipboard=()");
  });

  it("5. X-Frame-Options is DENY", async () => {
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const frameOpt = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "x-frame-options"
    );
    expect(frameOpt).toBeDefined();
    expect(frameOpt!.value).toBe("DENY");
  });

  it("6. Hardened Content-Security-Policy (CSP) is configured with required security directives", async () => {
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const csp = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "content-security-policy"
    );
    expect(csp).toBeDefined();
    expect(csp!.value).toContain("default-src 'self'");
    expect(csp!.value).toContain("base-uri 'self'");
    expect(csp!.value).toContain("object-src 'none'");
    expect(csp!.value).toContain("frame-ancestors 'none'");
    expect(csp!.value).toContain("form-action 'self'");
    expect(csp!.value).toContain("script-src");
    expect(csp!.value).toContain("style-src");
    expect(csp!.value).toContain("img-src");
    expect(csp!.value).toContain("font-src");
    expect(csp!.value).toContain("connect-src");
    expect(csp!.value).not.toMatch(/(^|\s)\*(;|\s|$)/);
  });

  it("7. Production configuration includes Strict-Transport-Security (HSTS)", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const hsts = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "strict-transport-security"
    );
    expect(hsts).toBeDefined();
    expect(hsts!.value).toContain("max-age=31536000");
    expect(hsts!.value).toContain("includeSubDomains");
  });

  it("8. Development configuration omits Strict-Transport-Security", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "development";
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const hsts = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "strict-transport-security"
    );
    expect(hsts).toBeUndefined();
  });

  it("9. Hardened CSP policy avoids broad wildcard sources and disables unsafe-eval in production", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const headerConfigs = await nextConfig.headers!();
    const globalConfig = headerConfigs.find((h) => h.source === "/:path*");
    const csp = globalConfig!.headers.find(
      (h) => h.key.toLowerCase() === "content-security-policy"
    );
    expect(csp).toBeDefined();
    expect(csp!.value).not.toContain("'unsafe-eval'");
    expect(csp!.value).toContain("upgrade-insecure-requests");
    expect(csp!.value).not.toMatch(/(^|\s)\*(;|\s|$)/);
  });

  it("10. Existing Next.js configuration is preserved intact", () => {
    expect(nextConfig.serverExternalPackages).toEqual(["@napi-rs/canvas", "pdfjs-dist"]);
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe("10mb");
  });
});
