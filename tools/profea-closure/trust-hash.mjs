import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const REPO_ROOT = process.cwd();

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function normalizeRel(filePath, baseDir = REPO_ROOT) {
  return path.relative(baseDir, filePath).replace(/\\/g, '/');
}

export function getProductPlaneHash(baseDir = REPO_ROOT) {
  const dirs = ['src', 'tests', 'supabase', 'public'].map((d) => path.join(baseDir, d));
  let files = [];
  const getFiles = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) getFiles(full);
      else if (entry.isFile()) files.push(full);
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
