import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Completion 12 — Test Discovery & Local DB Boundary Architecture', () => {
  const rootDir = process.cwd();
  const pkgPath = path.join(rootDir, 'package.json');
  const vitestConfigPath = path.join(rootDir, 'vitest.config.ts');
  const harnessPath = path.join(rootDir, 'scripts', 'test-real-db-local.mjs');

  it('package.json defines generic bounded test:local without hardcoded file paths', () => {
    expect(fs.existsSync(pkgPath)).toBe(true);
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

    expect(pkg.scripts).toBeDefined();
    expect(pkg.scripts['test:local']).toBe('vitest run');
    expect(pkg.scripts['test:local']).not.toMatch(/\.test\.(ts|tsx|js|mjs)/);
  });

  it('package.json routes test:real-db through standardized local harness', () => {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    expect(pkg.scripts['test:real-db']).toBe('node scripts/test-real-db-local.mjs');
  });

  it('vitest.config.ts includes src, architecture, and integration tests in automatic discovery', () => {
    expect(fs.existsSync(vitestConfigPath)).toBe(true);
    const configContent = fs.readFileSync(vitestConfigPath, 'utf8');

    expect(configContent).toContain('src/**/*.test.{ts,tsx}');
    expect(configContent).toContain('tests/architecture/**/*.test.{ts,tsx}');
    expect(configContent).toContain('tests/integration/**/*.test.{ts,tsx}');
  });

  it('vitest.config.ts excludes real-db, e2e, scripts, and profea-loop from default test:local suite', () => {
    const configContent = fs.readFileSync(vitestConfigPath, 'utf8');

    expect(configContent).toContain('tests/integration/real-db/**');
    expect(configContent).toContain('tests/e2e/**');
    expect(configContent).toContain('scripts/**');
    expect(configContent).toContain('**/.profea-loop/**');
  });

  it('scripts/test-real-db-local.mjs enforces fail-closed local loopback validation and rejects remote domains', () => {
    expect(fs.existsSync(harnessPath)).toBe(true);
    const harnessContent = fs.readFileSync(harnessPath, 'utf8');

    expect(harnessContent).toContain('127.0.0.1');
    expect(harnessContent).toContain('localhost');
    expect(harnessContent).toContain('REMOTE_DB_ACCESS_BLOCKED');
    expect(harnessContent).toContain('PRODUCTION_ENVIRONMENT_BLOCKED');
  });

  it('scripts/test-real-db-local.mjs contains local fresh-schema reset before Vitest execution and propagates failure', () => {
    const harnessContent = fs.readFileSync(harnessPath, 'utf8');

    expect(harnessContent).toContain('supabase');
    expect(harnessContent).toContain('db');
    expect(harnessContent).toContain('reset');
    expect(harnessContent).toContain('--local');
    expect(harnessContent).toContain('--no-seed');

    // Structural ordering: reset occurs before running Vitest
    const resetIndex = harnessContent.indexOf('resetArgs');
    const vitestIndex = harnessContent.indexOf('vitestArgs');
    expect(resetIndex).toBeGreaterThan(-1);
    expect(vitestIndex).toBeGreaterThan(resetIndex);

    // Dynamic discovery without static file lists
    expect(harnessContent).toContain('discoverRealDbTests');
    expect(harnessContent).not.toContain('s06-multi-tenant-relational-isolation.test.ts');
  });
});
