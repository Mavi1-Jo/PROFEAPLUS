import { describe, it as test } from "vitest";
import assert from "node:assert";
import { resolveAulaGuardServerDeploymentStage } from "./pilot-environment";

describe("AulaGuard Pilot Environment Resolver", () => {
  test("resolves production when VERCEL_ENV is production", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "production" });
    assert.strictEqual(stage, "production");
  });

  test("resolves preview when VERCEL_ENV is preview", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "preview" });
    assert.strictEqual(stage, "preview");
  });

  test("resolves unknown when VERCEL_ENV is development", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "development" });
    assert.strictEqual(stage, "unknown");
  });

  test("resolves unknown when VERCEL_ENV is absent", () => {
    const stage = resolveAulaGuardServerDeploymentStage({});
    assert.strictEqual(stage, "unknown");
  });

  test("resolves unknown when VERCEL_ENV is unknown", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "something_else" });
    assert.strictEqual(stage, "unknown");
  });

  test("resolves qa_internal when qaInternal is true and VERCEL_ENV is absent", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ qaInternal: true });
    assert.strictEqual(stage, "qa_internal");
  });

  test("production takes precedence over qaInternal", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "production", qaInternal: true });
    assert.strictEqual(stage, "production");
  });

  test("preview takes precedence over qaInternal", () => {
    const stage = resolveAulaGuardServerDeploymentStage({ vercelEnv: "preview", qaInternal: true });
    assert.strictEqual(stage, "preview");
  });
});
