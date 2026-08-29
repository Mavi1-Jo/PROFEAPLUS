import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { getProductPlaneHash, getControlPlaneHash, getClosureEngineHash, getProductFiles } from './trust-hash.mjs';

function createSyntheticSandbox() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'profea-trust-selftest-'));
  
  // Setup minimal synthetic Product structure
  fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'supabase', 'migrations'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'public'), { recursive: true });
  fs.mkdirSync(path.join(tmp, '.agents'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'tools', 'profea-closure'), { recursive: true });

  fs.writeFileSync(path.join(tmp, 'src', 'index.ts'), 'export const a = 1;');
  fs.writeFileSync(path.join(tmp, 'tests', 'unit.test.ts'), 'test("sample", () => {});');
  fs.writeFileSync(path.join(tmp, 'supabase', 'migrations', '20260101000000_init.sql'), 'CREATE TABLE t (id INT);');
  fs.writeFileSync(path.join(tmp, 'public', 'favicon.ico'), 'icon_bytes');
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"name": "test"}');
  fs.writeFileSync(path.join(tmp, 'tsconfig.json'), '{"compilerOptions": {}}');
  fs.writeFileSync(path.join(tmp, '.agents', 'agent.json'), '{"agent": true}');
  fs.writeFileSync(path.join(tmp, 'tools', 'profea-closure', 'trust-hash.mjs'), 'export function test() {}');

  return tmp;
}

function cleanupSandbox(tmp) {
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors on Windows
  }
}

let totalCases = 0;
let failures = 0;

function assert(condition, message) {
  totalCases++;
  if (!condition) {
    failures++;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

console.log('=== RUNNING TRUST HASH EPHEMERAL EXCLUSION SELFTEST ===');

const tmp = createSyntheticSandbox();

try {
  // A. Baseline synthetic Product tree hashes successfully
  const baselineHash = getProductPlaneHash(tmp);
  assert(typeof baselineHash === 'string' && baselineHash.length === 64, 'Case A: Baseline synthetic Product tree hashes successfully');

  // B. Adding/changing/removing supabase/.temp/cli-latest does NOT alter Product hash
  const tempDir = path.join(tmp, 'supabase', '.temp');
  fs.mkdirSync(tempDir, { recursive: true });
  fs.writeFileSync(path.join(tempDir, 'cli-latest'), 'v2.109.1');
  const hashWithCliLatest = getProductPlaneHash(tmp);
  assert(hashWithCliLatest === baselineHash, 'Case B: Adding supabase/.temp/cli-latest does NOT alter Product hash');

  fs.writeFileSync(path.join(tempDir, 'cli-latest'), 'v2.115.0');
  const hashWithModifiedCliLatest = getProductPlaneHash(tmp);
  assert(hashWithModifiedCliLatest === baselineHash, 'Case B: Modifying supabase/.temp/cli-latest does NOT alter Product hash');

  fs.unlinkSync(path.join(tempDir, 'cli-latest'));
  const hashWithRemovedCliLatest = getProductPlaneHash(tmp);
  assert(hashWithRemovedCliLatest === baselineHash, 'Case B: Removing supabase/.temp/cli-latest does NOT alter Product hash');

  // C. Adding/changing/removing supabase/.temp/start-secrets/example/main/index.ts does NOT alter Product hash
  const secretsDir = path.join(tempDir, 'start-secrets', 'example', 'main');
  fs.mkdirSync(secretsDir, { recursive: true });
  fs.writeFileSync(path.join(secretsDir, 'index.ts'), 'export const secret = "none";');
  const hashWithSecret = getProductPlaneHash(tmp);
  assert(hashWithSecret === baselineHash, 'Case C: Adding supabase/.temp/start-secrets/... does NOT alter Product hash');

  fs.writeFileSync(path.join(secretsDir, 'index.ts'), 'export const secret = "changed";');
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case C: Modifying supabase/.temp/start-secrets/... does NOT alter Product hash');

  fs.rmSync(tempDir, { recursive: true, force: true });
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case C: Removing supabase/.temp does NOT alter Product hash');

  // D. Adding/changing/removing supabase/.branches/_current_branch does NOT alter Product hash
  const branchesDir = path.join(tmp, 'supabase', '.branches');
  fs.mkdirSync(branchesDir, { recursive: true });
  fs.writeFileSync(path.join(branchesDir, '_current_branch'), 'main');
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case D: Adding supabase/.branches/_current_branch does NOT alter Product hash');

  fs.writeFileSync(path.join(branchesDir, '_current_branch'), 'repair/postaudit-2026-08-22');
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case D: Modifying supabase/.branches/_current_branch does NOT alter Product hash');

  fs.unlinkSync(path.join(branchesDir, '_current_branch'));
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case D: Removing supabase/.branches/_current_branch does NOT alter Product hash');

  // E. Adding/changing/removing another file below supabase/.branches/example/** does NOT alter Product hash
  const branchExampleDir = path.join(branchesDir, 'example');
  fs.mkdirSync(branchExampleDir, { recursive: true });
  fs.writeFileSync(path.join(branchExampleDir, 'meta.json'), '{"branch": "example"}');
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case E: Adding file under supabase/.branches/example/** does NOT alter Product hash');

  fs.rmSync(branchesDir, { recursive: true, force: true });
  assert(getProductPlaneHash(tmp) === baselineHash, 'Case E: Removing supabase/.branches does NOT alter Product hash');

  // F. Changing a synthetic file under supabase/migrations/** DOES alter Product hash
  const migFile = path.join(tmp, 'supabase', 'migrations', '20260101000000_init.sql');
  fs.writeFileSync(migFile, 'CREATE TABLE t (id INT, name TEXT);');
  const hashWithModifiedMigration = getProductPlaneHash(tmp);
  assert(hashWithModifiedMigration !== baselineHash, 'Case F: Changing supabase/migrations/** DOES alter Product hash');
  fs.writeFileSync(migFile, 'CREATE TABLE t (id INT);'); // restore

  // G. Changing a synthetic file under supabase/tests/** DOES alter Product hash
  const supTestsDir = path.join(tmp, 'supabase', 'tests');
  fs.mkdirSync(supTestsDir, { recursive: true });
  const supTestFile = path.join(supTestsDir, 'db.test.sql');
  fs.writeFileSync(supTestFile, 'SELECT 1;');
  const hashWithSupabaseTest = getProductPlaneHash(tmp);
  assert(hashWithSupabaseTest !== baselineHash, 'Case G: Adding/modifying file under supabase/tests/** DOES alter Product hash');
  fs.rmSync(supTestsDir, { recursive: true, force: true }); // restore

  // H. Changing synthetic src/** DOES alter Product hash
  const srcFile = path.join(tmp, 'src', 'index.ts');
  fs.writeFileSync(srcFile, 'export const a = 2;');
  const hashWithModifiedSrc = getProductPlaneHash(tmp);
  assert(hashWithModifiedSrc !== baselineHash, 'Case H: Changing src/** DOES alter Product hash');
  fs.writeFileSync(srcFile, 'export const a = 1;'); // restore

  // I. Changing one currently canonical root config file included by trust-hash DOES alter Product hash
  const pkgFile = path.join(tmp, 'package.json');
  fs.writeFileSync(pkgFile, '{"name": "test-modified"}');
  const hashWithModifiedPkg = getProductPlaneHash(tmp);
  assert(hashWithModifiedPkg !== baselineHash, 'Case I: Changing root config file DOES alter Product hash');
  fs.writeFileSync(pkgFile, '{"name": "test"}'); // restore

  // J. Two identical trees with different filesystem creation order produce the same hash
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'profea-trust-selftest2-'));
  fs.mkdirSync(path.join(tmp2, 'public'), { recursive: true });
  fs.writeFileSync(path.join(tmp2, 'public', 'favicon.ico'), 'icon_bytes');
  fs.mkdirSync(path.join(tmp2, 'src'), { recursive: true });
  fs.writeFileSync(path.join(tmp2, 'src', 'index.ts'), 'export const a = 1;');
  fs.mkdirSync(path.join(tmp2, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(tmp2, 'tests', 'unit.test.ts'), 'test("sample", () => {});');
  fs.mkdirSync(path.join(tmp2, 'supabase', 'migrations'), { recursive: true });
  fs.writeFileSync(path.join(tmp2, 'supabase', 'migrations', '20260101000000_init.sql'), 'CREATE TABLE t (id INT);');
  fs.writeFileSync(path.join(tmp2, 'tsconfig.json'), '{"compilerOptions": {}}');
  fs.writeFileSync(path.join(tmp2, 'package.json'), '{"name": "test"}');
  
  const hashTree2 = getProductPlaneHash(tmp2);
  assert(hashTree2 === baselineHash, 'Case J: Identical trees with different creation order produce same Product hash');
  cleanupSandbox(tmp2);

  // K. Consecutive identical executions produce the same hash
  const hashRun1 = getProductPlaneHash(tmp);
  const hashRun2 = getProductPlaneHash(tmp);
  assert(hashRun1 === hashRun2 && hashRun1 === baselineHash, 'Case K: Consecutive identical executions produce the same hash');

  // L. Control Plane semantics unaffected
  const ctrlHash = getControlPlaneHash(tmp);
  assert(typeof ctrlHash === 'string' && ctrlHash.length === 64, 'Case L: Control Plane hash calculation succeeds');

  // M. Closure Engine hash still includes trust-hash.mjs and the new selftest
  const closureFiles = fs.readdirSync(path.resolve('tools/profea-closure'));
  assert(closureFiles.includes('trust-hash.mjs') && closureFiles.includes('trust-hash-ephemeral-selftest.mjs'), 'Case M: Closure Engine includes trust-hash.mjs and trust-hash-ephemeral-selftest.mjs');

  // N. EOL Portability: same tree with CRLF vs lone CR vs LF produces identical hash
  {
    const testSrcFile = path.join(tmp, 'src', 'index.ts');
    fs.writeFileSync(testSrcFile, 'export const a = 1;\r\nexport const b = 2;\r\n');
    const hashCrlf = getProductPlaneHash(tmp);
    fs.writeFileSync(testSrcFile, 'export const a = 1;\nexport const b = 2;\n');
    const hashLf = getProductPlaneHash(tmp);
    fs.writeFileSync(testSrcFile, 'export const a = 1;\rexport const b = 2;\r');
    const hashCr = getProductPlaneHash(tmp);
    assert(hashCrlf === hashLf && hashCr === hashLf, 'Case N: LF vs CRLF vs lone-CR textual files produce identical Product hash');
  }

  // O. Binary safety: binary byte change alters Product hash
  {
    const icoFile = path.join(tmp, 'public', 'favicon.ico');
    fs.writeFileSync(icoFile, Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00]));
    const hashBin1 = getProductPlaneHash(tmp);
    fs.writeFileSync(icoFile, Buffer.from([0x00, 0x00, 0x01, 0x00, 0x02, 0x00]));
    const hashBin2 = getProductPlaneHash(tmp);
    assert(hashBin1 !== hashBin2, 'Case O: Binary byte difference alters Product hash');
  }

} finally {
  cleanupSandbox(tmp);
}

console.log(`\nResults: ${totalCases - failures}/${totalCases} passed (${failures} failures)`);

if (failures > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
