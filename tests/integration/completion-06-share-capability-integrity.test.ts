import { describe, it as test, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("PA05 — Test Prep Share Capability Integrity (Static Verification)", () => {
  const migrationPath = path.join(
    process.cwd(),
    "supabase/migrations/20260822000001_pa05_test_prep_share_capability_integrity.sql"
  );
  const routePath = path.join(
    process.cwd(),
    "src/app/api/public/test-prep/[token]/route.ts"
  );
  const historicalMigrationPath = path.join(
    process.cwd(),
    "supabase/migrations/20260524000001_test_prep_public_share_rpc.sql"
  );

  test("1. PA05 migration file exists and is non-empty", () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content.length).toBeGreaterThan(50);
  });

  test("2. Legacy RPC execution revoked: profea_record_test_prep_share_download(uuid) revoked from PUBLIC, anon, authenticated", () => {
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content).toMatch(
      /REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+public\.profea_record_test_prep_share_download\s*\(\s*uuid\s*\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
    );
  });

  test("3. Capability-bound RPC defined: profea_record_test_prep_share_download(text) takes token_hash", () => {
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content).toMatch(
      /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.profea_record_test_prep_share_download\s*\(\s*p_token_hash\s+text\s*\)/i
    );
    expect(content).toContain("WHERE token_hash = p_token_hash");
    expect(content).toContain("revoked_at IS NULL");
    expect(content).toContain("expires_at > now()");
  });

  test("4. Safe search path: function explicitly sets search_path = public, pg_temp", () => {
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content).toMatch(/SET\s+search_path\s*=\s*public,\s*pg_temp/i);
    expect(content).toContain("SECURITY DEFINER");
  });

  test("5. Privilege Grants: only capability-bound text signature granted to anon/authenticated/service_role", () => {
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content).toMatch(
      /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.profea_record_test_prep_share_download\s*\(\s*text\s*\)\s+TO\s+anon,\s*authenticated,\s*service_role/i
    );
  });

  test("6. No direct table grants to anon in migration", () => {
    const content = fs.readFileSync(migrationPath, "utf8");
    expect(content).not.toMatch(/GRANT\s+(SELECT|INSERT|UPDATE|DELETE|ALL)\s+ON\s+public\.test_prep_share_links\s+TO\s+anon/i);
  });

  test("7. Public route uses p_token_hash and no longer passes p_link_id", () => {
    const content = fs.readFileSync(routePath, "utf8");
    expect(content).toContain("p_token_hash: tokenHash");
    expect(content).not.toContain("p_link_id: row.link_id");
  });

  test("8. Public route hashes token with sha256 and does not log raw token", () => {
    const content = fs.readFileSync(routePath, "utf8");
    expect(content).toContain('createHash("sha256")');
    expect(content).not.toMatch(/console\.(log|info|debug)\(.*token/i);
  });

  test("9. Historical migration remains unchanged", () => {
    expect(fs.existsSync(historicalMigrationPath)).toBe(true);
    const content = fs.readFileSync(historicalMigrationPath, "utf8");
    expect(content).toContain("profea_resolve_test_prep_share_link");
  });

  test("10. Public route retains safe service_role isolation for storage signing only", () => {
    const content = fs.readFileSync(routePath, "utf8");
    expect(content).toContain("createServiceClient()");
    expect(content).toContain("createSignedUrl");
    expect(content).toContain("NextResponse.redirect");
  });
});
