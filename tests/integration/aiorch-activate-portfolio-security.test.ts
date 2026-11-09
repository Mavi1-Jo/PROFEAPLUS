/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP03 / MP07 / SECURITY HARDENING)
 * Integration / Security Tests: Portfolio Activation RPC Least-Privilege Certification
 *
 * Verifies:
 * - Public, anon, and authenticated EXECUTE privileges are revoked from activate_portfolio_atomic_rpc.
 * - service_role EXECUTE privilege is explicitly granted.
 * - Function remains SECURITY DEFINER.
 * - Existing admin actor validation (p_actor_id in admin_users) is preserved.
 * - No current_user / auth.uid() pseudo-binding is added to the function body.
 * - Cold-start INITIAL_BOOTSTRAP path is preserved.
 * - MP07 execute_governed_promotion_atomic_rpc remains intact and isolated.
 */

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(__dirname, "../../");

describe("AIORCH Portfolio Activation RPC Security Hardening Suite", () => {
  const hardeningMigrationPath = path.join(
    rootDir,
    "supabase/migrations/20260909000015_aiorch_activate_portfolio_rpc_security_hardening.sql"
  );
  const mp03MigrationPath = path.join(
    rootDir,
    "supabase/migrations/20260909000005_aiorch_mp03_portfolio_authority.sql"
  );
  const mp07MigrationPath = path.join(
    rootDir,
    "supabase/migrations/20260909000009_aiorch_mp07_governed_activation.sql"
  );

  it("1. Verifies security hardening migration exists and is correctly named", () => {
    expect(fs.existsSync(hardeningMigrationPath)).toBe(true);
  });

  describe("2. Security Hardening Migration ACL Contract", () => {
    const migrationSql = fs.readFileSync(hardeningMigrationPath, "utf-8");

    it("revokes EXECUTE from PUBLIC", () => {
      const publicRevoke = /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.activate_portfolio_atomic_rpc\s*\([\s\S]*?\)\s*FROM\s+PUBLIC/i;
      expect(migrationSql).toMatch(publicRevoke);
    });

    it("revokes EXECUTE from anon", () => {
      const anonRevoke = /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.activate_portfolio_atomic_rpc\s*\([\s\S]*?\)\s*FROM\s+anon/i;
      expect(migrationSql).toMatch(anonRevoke);
    });

    it("revokes EXECUTE from authenticated", () => {
      const authRevoke = /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.activate_portfolio_atomic_rpc\s*\([\s\S]*?\)\s*FROM\s+authenticated/i;
      expect(migrationSql).toMatch(authRevoke);
    });

    it("grants EXECUTE exclusively to service_role", () => {
      const serviceRoleGrant = /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.activate_portfolio_atomic_rpc\s*\([\s\S]*?\)\s*TO\s+service_role/i;
      expect(migrationSql).toMatch(serviceRoleGrant);
    });

    it("uses exact physical signature with 7 parameters", () => {
      const sigPattern = /public\.activate_portfolio_atomic_rpc\s*\(\s*text\s*,\s*uuid\s*,\s*uuid\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*\)/i;
      expect(migrationSql).toMatch(sigPattern);
    });
  });

  describe("3. MP03 Baseline Function Definition & Immutability", () => {
    const mp03Sql = fs.readFileSync(mp03MigrationPath, "utf-8");

    it("confirms activate_portfolio_atomic_rpc is declared SECURITY DEFINER", () => {
      const secDefinerPattern = /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.activate_portfolio_atomic_rpc[\s\S]*?SECURITY\s+DEFINER/i;
      expect(mp03Sql).toMatch(secDefinerPattern);
    });

    it("preserves p_actor_id active-admin validation", () => {
      expect(mp03Sql).toContain("SELECT 1 FROM public.admin_users WHERE id = p_actor_id AND is_active = true");
    });

    it("does NOT contain pseudo-binding based on current_user inside SECURITY DEFINER body", () => {
      // In SECURITY DEFINER, current_user evaluates to function owner (postgres), so checking current_user = p_actor_id is defective
      const hardeningSql = fs.readFileSync(hardeningMigrationPath, "utf-8");
      expect(hardeningSql).not.toMatch(/current_user\s*=\s*p_actor_id/i);
      expect(hardeningSql).not.toMatch(/auth\.uid\(\)\s*=\s*p_actor_id/i);
    });

    it("preserves cold-start INITIAL_BOOTSTRAP path in MP03", () => {
      expect(mp03Sql).toContain("'INITIAL_BOOTSTRAP'");
      expect(mp03Sql).toContain("Initial bootstrap row for this environment");
      expect(mp03Sql).toContain("INSERT INTO public.ai_portfolio_runtime_state");
    });
  });

  describe("4. MP07 Governed Promotion Authority Isolation", () => {
    const mp07Sql = fs.readFileSync(mp07MigrationPath, "utf-8");

    it("confirms MP07 execute_governed_promotion_atomic_rpc has independent service_role grant", () => {
      expect(mp07Sql).toMatch(/REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.execute_governed_promotion_atomic_rpc[\s\S]*?FROM\s+PUBLIC,\s*anon,\s*authenticated/i);
      expect(mp07Sql).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.execute_governed_promotion_atomic_rpc[\s\S]*?TO\s+service_role/i);
    });

    it("confirms MP07 does not overwrite or drop activate_portfolio_atomic_rpc", () => {
      expect(mp07Sql).not.toContain("DROP FUNCTION public.activate_portfolio_atomic_rpc");
    });
  });
});
