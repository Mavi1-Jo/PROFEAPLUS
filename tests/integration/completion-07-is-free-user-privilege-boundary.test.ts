import { describe, test, expect } from "vitest";
import fs from "fs";
import path from "path";

const REPO_ROOT = process.cwd();
const C07_MIGRATION_PATH = path.join(REPO_ROOT, "supabase/migrations/20260816000000_c07_atomic_free_resource_caps.sql");
const PA04_MIGRATION_PATH = path.join(REPO_ROOT, "supabase/migrations/20260822000000_pa04_c07_is_free_user_security_definer_hardening.sql");

describe("PA04 / Completion 07 — is_free_user Privilege Boundary & Static Security Audit", () => {
  test("A. Historical C07 migration remains present and untouched", () => {
    expect(fs.existsSync(C07_MIGRATION_PATH)).toBe(true);
    const c07Content = fs.readFileSync(C07_MIGRATION_PATH, "utf8");
    expect(c07Content).toContain("CREATE OR REPLACE FUNCTION public.is_free_user(p_user_id uuid)");
    expect(c07Content).toContain("CREATE OR REPLACE FUNCTION public.enforce_c07_atomic_resource_caps()");
  });

  test("B. New PA04 migration targets exact function signature: public.is_free_user(uuid)", () => {
    expect(fs.existsSync(PA04_MIGRATION_PATH)).toBe(true);
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).toMatch(/ALTER\s+FUNCTION\s+public\.is_free_user\s*\(\s*uuid\s*\)/i);
    expect(pa04Content).toMatch(/REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+public\.is_free_user\s*\(\s*uuid\s*\)/i);
  });

  test("C. Safe search_path is explicitly set to public, pg_temp", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).toMatch(/SET\s+search_path\s*=\s*public\s*,\s*pg_temp\s*;/i);
  });

  test("D. EXECUTE privilege is explicitly revoked from PUBLIC, anon, and authenticated", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).toMatch(/FROM\s+PUBLIC\s*,\s*anon\s*,\s*authenticated\s*;/i);
  });

  test("E. Migration does NOT grant direct EXECUTE back to unauthorized roles", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).not.toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.is_free_user.*TO\s+(anon|authenticated|PUBLIC)/i);
  });

  test("F. Migration does NOT replace or redefine the is_free_user function body", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).not.toMatch(/CREATE\s+(OR\s+REPLACE\s+)?FUNCTION\s+(public\.)?is_free_user/i);
  });

  test("G. Migration does NOT alter C07 resource limit values or trigger definitions", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).not.toMatch(/DROP\s+TRIGGER/i);
    expect(pa04Content).not.toMatch(/CREATE\s+TRIGGER/i);
    expect(pa04Content).not.toMatch(/DROP\s+FUNCTION/i);
  });

  test("H. Migration does NOT drop or disable enforce_c07_atomic_resource_caps", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).not.toContain("enforce_c07_atomic_resource_caps");
  });

  test("I. No broad unrelated privilege mutation or table alterations", () => {
    const pa04Content = fs.readFileSync(PA04_MIGRATION_PATH, "utf8");
    expect(pa04Content).not.toMatch(/GRANT\s+ALL/i);
    expect(pa04Content).not.toMatch(/ALTER\s+TABLE/i);
    expect(pa04Content).not.toMatch(/ALTER\s+DEFAULT\s+PRIVILEGES/i);
  });

  test("J. Historical migration count and sequence integrity", () => {
    const migrationsDir = path.join(REPO_ROOT, "supabase/migrations");
    const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith(".sql")).sort();
    expect(files.length).toBeGreaterThanOrEqual(48);
    expect(files).toContain("20260816000000_c07_atomic_free_resource_caps.sql");
    expect(files).toContain("20260822000000_pa04_c07_is_free_user_security_definer_hardening.sql");
    expect(files).toContain("20260823000000_postaudit_explicit_data_api_grants.sql");
  });
});
