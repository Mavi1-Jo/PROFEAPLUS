import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

function scanDirForImports(dir: string, forbiddenPatterns: RegExp[]): Array<{ file: string; match: string }> {
  const violations: Array<{ file: string; match: string }> = [];

  function walk(current: string) {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        if (ent.name !== 'node_modules' && ent.name !== '.next') {
          walk(full);
        }
      } else if (ent.isFile() && /\.(ts|tsx|js|mjs|jsx)$/.test(ent.name)) {
        const content = fs.readFileSync(full, 'utf-8');
        for (const pat of forbiddenPatterns) {
          if (pat.test(content)) {
            violations.push({ file: full.replace(/\\/g, '/'), match: pat.source });
          }
        }
      }
    }
  }

  walk(dir);
  return violations;
}

describe('Automation Engine V1: Control Plane Boundary Invariant', () => {
  it('strictly forbids runtime Product imports of Control Plane, Decision Loops, and Closure scripts', () => {
    const forbidden = [
      /from\s+['"].*\.agents/i,
      /import\s+['"].*\.agents/i,
      /from\s+['"].*\.profea-loop/i,
      /import\s+['"].*\.profea-loop/i,
      /from\s+['"].*\.profea-closure/i,
      /import\s+['"].*\.profea-closure/i,
      /profea-loop-controller/i,
    ];

    const violations = scanDirForImports(path.resolve(process.cwd(), 'src'), forbidden);
    expect(violations).toEqual([]);
  });
});
