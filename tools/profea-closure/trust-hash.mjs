import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const REPO_ROOT = process.cwd();

export const TRUST_HASH_ALGORITHM = 'EOL_CANONICAL_TEXT_V2';

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.sql',
  '.css',
  '.svg',
  '.md',
  '.txt',
  '.toml',
  '.yaml',
  '.yml'
]);

function isTextFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  if (isTextFile(filePath)) {
    const canonicalText = buf.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    return crypto.createHash('sha256').update(canonicalText, 'utf8').digest('hex');
  }
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function normalizeRel(filePath, baseDir = REPO_ROOT) {
  return path.relative(baseDir, filePath).replace(/\\/g, '/');
}

function isExcludedPath(relPath) {
  return (
    relPath === 'supabase/.temp' ||
    relPath.startsWith('supabase/.temp/') ||
    relPath === 'supabase/.branches' ||
    relPath.startsWith('supabase/.branches/')
  );
}

export function getProductFiles(baseDir = REPO_ROOT) {
  const dirs = ['src', 'tests', 'supabase', 'public'].map((d) => path.join(baseDir, d));
  let files = [];
  const getFiles = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = normalizeRel(full, baseDir);
      if (isExcludedPath(rel)) {
        continue;
      }
      if (entry.isDirectory()) {
        getFiles(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  };
  dirs.forEach(getFiles);
  for (const f of [
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'eslint.config.mjs',
    'vitest.config.ts',
    'playwright.config.ts',
    'next.config.ts',
    'postcss.config.mjs'
  ]) {
    const fp = path.join(baseDir, f);
    if (fs.existsSync(fp)) files.push(fp);
  }
  files.sort((a, b) => normalizeRel(a, baseDir).localeCompare(normalizeRel(b, baseDir)));
  return files;
}

export function getProductPlaneHash(baseDir = REPO_ROOT) {
  const files = getProductFiles(baseDir);
  const hasher = crypto.createHash('sha256');
  for (const f of files) {
    const rel = normalizeRel(f, baseDir);
    const fileHash = sha256File(f);
    hasher.update(`${rel}:${fileHash}\n`);
  }
  return hasher.digest('hex');
}

export function getControlPlaneHash(baseDir = REPO_ROOT) {
  const dir = path.join(baseDir, '.agents');
  let files = [];
  const scan = (d) => {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) scan(full);
      else if (ent.isFile()) files.push(full);
    }
  };
  scan(dir);
  files.sort((a, b) => normalizeRel(a, baseDir).localeCompare(normalizeRel(b, baseDir)));

  const hasher = crypto.createHash('sha256');
  for (const f of files) {
    const rel = normalizeRel(f, baseDir);
    const fileHash = sha256File(f);
    hasher.update(`${rel}:${fileHash}\n`);
  }
  return hasher.digest('hex');
}

export function getClosureEngineHash(baseDir = REPO_ROOT) {
  const dir = path.join(baseDir, 'tools/profea-closure');
  let files = [];
  const scan = (d) => {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) scan(full);
      else if (ent.isFile()) files.push(full);
    }
  };
  scan(dir);
  files.sort((a, b) => normalizeRel(a, baseDir).localeCompare(normalizeRel(b, baseDir)));

  const hasher = crypto.createHash('sha256');
  for (const f of files) {
    const rel = normalizeRel(f, baseDir);
    const fileHash = sha256File(f);
    hasher.update(`${rel}:${fileHash}\n`);
  }
  return hasher.digest('hex');
}
