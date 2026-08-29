import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Real-DB Harness Hermeticity Architecture Boundary (T01 / F10)', () => {
  const rootDir = process.cwd();
  const harnessPath = path.join(rootDir, 'scripts', 'test-real-db-local.mjs');
  const packageJsonPath = path.join(rootDir, 'package.json');
  const packageLockPath = path.join(rootDir, 'package-lock.json');

  it('1. scripts/test-real-db-local.mjs exists and is readable', () => {
    expect(fs.existsSync(harnessPath)).toBe(true);
  });

  it('2. harness resolves project-local Supabase CLI and rejects bare PATH / Scoop / global execution', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    // Must resolve local node_modules path structurally via path.join
    expect(content).toMatch(/path\.join\(\s*root\s*,\s*['"]node_modules['"]\s*,\s*['"]supabase['"]\s*,\s*['"]dist['"]\s*,\s*['"]supabase\.js['"]\s*\)/);
    expect(content).toMatch(/path\.join\(\s*root\s*,\s*['"]node_modules['"]\s*,\s*['"]\.bin['"]\s*,\s*process\.platform\s*===\s*['"]win32['"]\s*\?\s*['"]supabase\.cmd['"]\s*:\s*['"]supabase['"]\s*\)/);

    // Must not invoke bare 'supabase' via spawn without resolved executable path
    expect(content).not.toMatch(/spawn(?:Sync)?\(\s*['"]supabase['"]/);

    // Must not reference scoop or global paths
    expect(content).not.toMatch(/scoop/i);
    expect(content).not.toMatch(/[C-Z]:\\[Users|Program]/i);
  });

  it('3. harness does not invoke npx, npx --yes, _npx cache, or package-spec execution', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    // No npx or npx --yes
    expect(content).not.toMatch(/npx\s+--yes/);
    expect(content).not.toMatch(/['"]npx['"]/);
    expect(content).not.toMatch(/_npx/);

    // No package spec like supabase@2.115.0
    expect(content).not.toMatch(/supabase@[0-9.]+/);
  });

  it('4. harness fails closed if project-local Supabase CLI is missing', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    expect(content).toContain('LOCAL_SUPABASE_CLI_MISSING');
    expect(content).toMatch(/throw new Error\(.*LOCAL_SUPABASE_CLI_MISSING.*\)/);
  });

  it('5. harness enforces strict loopback / local DB validation and blocks remote Supabase', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    expect(content).toContain('validateLocalUrl');
    expect(content).toContain('ALLOWED_LOCAL_HOSTS');
    expect(content).toContain('REMOTE_DB_ACCESS_BLOCKED');
    expect(content).toContain('REMOTE_SUPABASE_BLOCKED');
    expect(content).toContain('supabase.co');
  });

  it('6. harness performs fresh-schema db reset and propagates non-zero exit codes', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    expect(content).toContain('db');
    expect(content).toContain('reset');
    expect(content).toContain('--local');
    expect(content).toContain('--no-seed');
    expect(content).toContain('resetResult.status');
  });

  it('7. harness fails closed if zero real-DB tests are discovered', () => {
    const content = fs.readFileSync(harnessPath, 'utf8');

    expect(content).toContain('ZERO_REAL_DB_TESTS_FOUND');
    expect(content).toContain('discoveredTests.length === 0');
  });

  it('8. lockfile is coherent with package.json for Supabase 2.115.0', () => {
    expect(fs.existsSync(packageJsonPath)).toBe(true);
    expect(fs.existsSync(packageLockPath)).toBe(true);

    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const lock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));

    const expectedVersion = '2.115.0';

    // package.json devDependency must be 2.115.0
    expect(pkg.devDependencies?.supabase).toBe(expectedVersion);

    // package-lock root devDependencies must match
    expect(lock.packages?.['']?.devDependencies?.supabase).toBe(expectedVersion);

    // package-lock node_modules/supabase entry must be coherent
    const lockSupabase = lock.packages?.['node_modules/supabase'];
    expect(lockSupabase).toBeDefined();
    expect(lockSupabase.version).toBe(expectedVersion);
    expect(lockSupabase.resolved).toContain(`supabase-${expectedVersion}.tgz`);
    expect(lockSupabase.bin?.supabase).toBe('dist/supabase.js');

    // Platform optional dependencies metadata present
    expect(lockSupabase.optionalDependencies).toBeDefined();
    expect(lockSupabase.optionalDependencies['@supabase/cli-windows-x64']).toBe(expectedVersion);

    // Windows platform binary package entry present in lockfile
    const lockWinPlatform = lock.packages?.['node_modules/@supabase/cli-windows-x64'];
    expect(lockWinPlatform).toBeDefined();
    expect(lockWinPlatform.version).toBe(expectedVersion);
    expect(lockWinPlatform.resolved).toContain(`cli-windows-x64-${expectedVersion}.tgz`);
    expect(lockWinPlatform.integrity).toBeDefined();
  });
});
