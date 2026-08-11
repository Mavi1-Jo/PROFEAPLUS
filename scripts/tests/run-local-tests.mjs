import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execAsync = util.promisify(exec);
const MANIFEST_PATH = path.join(process.cwd(), 'scripts/tests/local-test-manifest.json');

async function findTestFiles(dir, fileList = []) {
  const files = await fs.readdir(dir);
  for (const file of files) {
    if (file === 'node_modules' || file === '.next' || file === 'dist') continue;
    const filePath = path.join(dir, file);
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      await findTestFiles(filePath, fileList);
    } else if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

async function run() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf-8'));
  const testFiles = await findTestFiles(path.join(process.cwd(), 'src'));

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  console.log(`Discovering tests... Found ${testFiles.length} files.`);

  for (const file of testFiles) {
    const relPath = path.relative(process.cwd(), file).replace(/\\/g, '/');
    const isExcluded = manifest.excludes.find(e => e.ruta === relPath);
    
    if (isExcluded) {
      console.log(`[SKIP] ${relPath} - ${isExcluded.razón}`);
      skipped++;
      continue;
    }

    const start = Date.now();
    try {
      // Mock APIs by using environment variables before executing tsx
      const env = { 
        ...process.env, 
        GEMINI_API_KEY: 'mock', 
        GOOGLE_API_KEY: 'mock', 
        DATABASE_URL: 'mock', 
        SUPABASE_URL: 'mock',
        SUPABASE_SERVICE_ROLE_KEY: 'mock',
        NEXT_PUBLIC_SUPABASE_URL: 'mock',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock'
      };
      // For Windows/Linux compatibility
      const { stdout, stderr } = await execAsync(`npx tsx "${file}"`, { env });
      const duration = Date.now() - start;
      console.log(`[PASS] ${relPath} (${duration}ms)`);
      passed++;
    } catch (error) {
      const duration = Date.now() - start;
      console.log(`[FAIL] ${relPath} (${duration}ms)`);
      console.error(error.stdout);
      console.error(error.stderr);
      failed++;
    }
  }

  console.log('\n=== TEST RESULTS ===');
  console.log(`Archivos descubiertos: ${testFiles.length}`);
  console.log(`Archivos ejecutados: ${passed + failed}`);
  console.log(`Archivos aprobados: ${passed}`);
  console.log(`Archivos fallidos: ${failed}`);
  console.log(`Archivos omitidos: ${skipped}`);

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
