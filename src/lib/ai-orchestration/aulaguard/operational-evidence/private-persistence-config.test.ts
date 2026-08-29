import { describe, it, expect } from "vitest";
import { getAulaGuardServerConfig } from "./private-persistence-config";

import assert from "assert";

async function runTests() {
  console.log("Running Private Persistence Config Tests...");

  const originalEnv = { ...process.env };

  const resetEnv = () => {
    process.env = { ...originalEnv };
  };

  try {
    // Test 1: Enabled
    resetEnv();
    process.env.VERCEL_ENV = "preview";
    process.env.AULAGUARD_PRIVATE_PERSISTENCE_ENABLED = "true";
    process.env.AULAGUARD_PRIVATE_SCHEMA_DEPLOYED = "true";
    process.env.AULAGUARD_FORCE_OBSERVE_ONLY = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-secret";
    
    let config = getAulaGuardServerConfig();
    assert.strictEqual(config.effectiveEnabled, true);
    assert.strictEqual(config.disabledReason, null);

    // Test 2: Not preview
    resetEnv();
    process.env.VERCEL_ENV = "production";
    process.env.AULAGUARD_PRIVATE_PERSISTENCE_ENABLED = "true";
    process.env.AULAGUARD_PRIVATE_SCHEMA_DEPLOYED = "true";
    process.env.AULAGUARD_FORCE_OBSERVE_ONLY = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-secret";
    
    config = getAulaGuardServerConfig();
    assert.strictEqual(config.effectiveEnabled, false);
    assert.strictEqual(config.disabledReason, "not_preview");

    // Test 3: Not requested
    resetEnv();
    process.env.VERCEL_ENV = "preview";
    process.env.AULAGUARD_PRIVATE_PERSISTENCE_ENABLED = "false";
    process.env.AULAGUARD_PRIVATE_SCHEMA_DEPLOYED = "true";
    process.env.AULAGUARD_FORCE_OBSERVE_ONLY = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-secret";
    
    config = getAulaGuardServerConfig();
    assert.strictEqual(config.effectiveEnabled, false);
    assert.strictEqual(config.disabledReason, "persistence_not_requested");

    // Test 4: Invalid config
    resetEnv();
    process.env.VERCEL_ENV = "preview";
    process.env.AULAGUARD_PRIVATE_PERSISTENCE_ENABLED = "true";
    process.env.AULAGUARD_PRIVATE_SCHEMA_DEPLOYED = "true";
    process.env.AULAGUARD_FORCE_OBSERVE_ONLY = "false";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-secret";
    
    config = getAulaGuardServerConfig();
    assert.strictEqual(config.effectiveEnabled, false);
    assert.strictEqual(config.disabledReason, "invalid_configuration");
    assert.strictEqual(config.forceObserveOnly, true);
    
    console.log("✅ All Config tests passed.");
  } catch (e) {
    console.error("❌ Config tests failed:", e);
    throw new Error("Test assertion failed via process.exit");
  } finally {
    process.env = originalEnv;
  }
}

describe("private-persistence-config", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
