import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

function validateLocalUrl(rawUrl, varName) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error(`MISSING_LOCAL_URL: ${varName} is not set.`);
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`INVALID_URL: ${varName} is not a valid URL: ${rawUrl}`);
  }

  if (!ALLOWED_LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `REMOTE_DB_ACCESS_BLOCKED: ${varName} hostname '${parsed.hostname}' is not local loopback. Remote access prohibited.`
    );
  }

  if (
    parsed.hostname.includes('supabase.co') ||
    parsed.hostname.includes('supabase.in') ||
    parsed.hostname.includes('supabase.net')
  ) {
    throw new Error(
      `REMOTE_SUPABASE_BLOCKED: ${varName} targets remote Supabase cloud. Only local Supabase is permitted.`
    );
  }

  return rawUrl;
}

function resolveLocalSupabaseExecutable() {
  const root = process.cwd();
  const localWrapper = path.join(root, 'node_modules', 'supabase', 'dist', 'supabase.js');
  const localBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'supabase.cmd' : 'supabase');

  if (fs.existsSync(localWrapper)) {
    return { command: process.execPath, argsPrefix: [localWrapper], resolvedPath: localWrapper };
  }

  if (fs.existsSync(localBin)) {
    return { command: localBin, argsPrefix: [], resolvedPath: localBin };
  }

  throw new Error('LOCAL_SUPABASE_CLI_MISSING: Project-local Supabase CLI not found in node_modules. Zero PATH fallback permitted.');
}

function resolveLocalVitestExecutable() {
  const root = process.cwd();
  const localVitestMjs = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');
  const localVitestBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'vitest.cmd' : 'vitest');

  if (fs.existsSync(localVitestMjs)) {
    return { command: process.execPath, argsPrefix: [localVitestMjs], resolvedPath: localVitestMjs };
  }

  if (fs.existsSync(localVitestBin)) {
    return { command: localVitestBin, argsPrefix: [], resolvedPath: localVitestBin };
  }

  throw new Error('LOCAL_VITEST_CLI_MISSING: Project-local Vitest CLI not found in node_modules.');
}

function discoverRealDbTests(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      results.push(...discoverRealDbTests(full));
    } else if (
      ent.isFile() &&
      (ent.name.endsWith('.test.ts') || ent.name.endsWith('.test.tsx'))
    ) {
      results.push(full.replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

async function runLocalDbHarness() {
  // 1. Enforce non-production / non-staging environment
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    console.error('PRODUCTION_ENVIRONMENT_BLOCKED: Cannot run real-DB harness in production or Vercel environment.');
    process.exit(1);
  }

  // 2. Establish and validate local Supabase URLs
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321';
  const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

  try {
    validateLocalUrl(supabaseUrl, 'NEXT_PUBLIC_SUPABASE_URL');
    validateLocalUrl(databaseUrl, 'DATABASE_URL');
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  console.log('[REAL-DB-HARNESS] Localhost target verified cleanly.');

  // 3. Resolve Project-Local Supabase Executable Hermetically
  let supaExec;
  try {
    supaExec = resolveLocalSupabaseExecutable();
    console.log(`[REAL-DB-HARNESS] Resolved project-local Supabase CLI: ${supaExec.resolvedPath}`);
  } catch (err) {
    console.error(`[REAL-DB-HARNESS] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  // 4. Perform Fresh-Schema Reset via Project-Local Supabase CLI
  console.log('[REAL-DB-HARNESS] Performing fresh-schema reset: supabase db reset --local --no-seed');
  const resetArgs = [...supaExec.argsPrefix, 'db', 'reset', '--local', '--no-seed'];

  const resetResult = spawnSync(supaExec.command, resetArgs, {
    stdio: 'inherit',
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, DATABASE_URL: databaseUrl }
  });

  if (resetResult.status !== 0) {
    console.error(`[REAL-DB-HARNESS] Fresh-schema reset failed with exit code ${resetResult.status}. Aborting tests.`);
    process.exit(resetResult.status || 1);
  }

  console.log('[REAL-DB-HARNESS] Fresh schema prepared successfully.');

  // 5. Dynamically discover real-DB test suite
  const realDbDir = path.join(process.cwd(), 'tests', 'integration', 'real-db');
  const discoveredTests = discoverRealDbTests(realDbDir);

  // Also include active integration real-DB suites located in tests/integration
  const integrationDir = path.join(process.cwd(), 'tests', 'integration');
  if (fs.existsSync(integrationDir)) {
    const additionalPatterns = [
      /^p2-.*-real-db\.test\.ts$/,
      /^req-045-.*-real-db\.test\.ts$/
    ];
    for (const file of fs.readdirSync(integrationDir)) {
      if (additionalPatterns.some((pattern) => pattern.test(file))) {
        discoveredTests.push(path.join(integrationDir, file).replace(/\\/g, '/'));
      }
    }
  }
  discoveredTests.sort();

  if (discoveredTests.length === 0) {
    console.error(`[REAL-DB-HARNESS] ZERO_REAL_DB_TESTS_FOUND in ${realDbDir}.`);
    process.exit(1);
  }

  console.log(`[REAL-DB-HARNESS] Discovered ${discoveredTests.length} real-DB test file(s). Running Vitest...`);

  // 6. Resolve Project-Local Vitest Executable Hermetically
  let vitestExec;
  try {
    vitestExec = resolveLocalVitestExecutable();
  } catch (err) {
    console.error(`[REAL-DB-HARNESS] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  // 7. Execute Vitest on discovered real-DB test files
  const vitestArgs = [...vitestExec.argsPrefix, 'run', '--config', 'scripts/test-real-db-local.mjs', ...discoveredTests];
  const vitestResult = spawnSync(vitestExec.command, vitestArgs, {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITEST_MAX_WORKERS: '1',
      VITEST_REAL_DB_RUNNER: '1',
      NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
      DATABASE_URL: databaseUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
      SUPABASE_SERVICE_ROLE_KEY:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
    }
  });

  // 8. Propagate exit code
  process.exit(vitestResult.status ?? 1);
}

if (!process.env.VITEST && !process.env.VITEST_REAL_DB_RUNNER) {
  runLocalDbHarness().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export default {
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    include: [
      'tests/integration/real-db/**/*.test.{ts,tsx}',
      'tests/integration/p2-*-real-db.test.ts',
      'tests/integration/req-045-*-real-db.test.ts',
    ],
    exclude: [
      '**/node_modules/**',
      '**/.git/**',
      '**/.profea-loop/**',
      'tests/e2e/**',
      'scripts/**',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(process.cwd(), './src'),
      'server-only': path.resolve(process.cwd(), './tests/mocks/server-only.ts')
    }
  }
};
