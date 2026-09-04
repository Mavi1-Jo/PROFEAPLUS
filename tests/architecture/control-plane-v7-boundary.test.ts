import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Control Plane V7 Runtime Import Boundary & Contract Isolation (RSK-24)', () => {
  const repoRoot = process.cwd();
  const srcDir = path.join(repoRoot, 'src');

  it('Product Plane runtime code MUST NOT import Control Plane or .agents modules', () => {
    const forbiddenPatterns = [
      /from\s+['"][^'"]*\.agents[^'"]*['"]/g,
      /from\s+['"][^'"]*\.profea-loop[^'"]*['"]/g,
      /from\s+['"][^'"]*profea-loop-controller[^'"]*['"]/g,
      /from\s+['"][^'"]*control_plane_contract[^'"]*['"]/g,
      /require\s*\(\s*['"][^'"]*\.agents[^'"]*['"]\s*\)/g,
      /require\s*\(\s*['"][^'"]*\.profea-loop[^'"]*['"]\s*\)/g
    ];

    const violations: { file: string; match: string }[] = [];

    function scanDir(dir: string) {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath);
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          for (const pat of forbiddenPatterns) {
            const matches = content.match(pat);
            if (matches) {
              for (const m of matches) {
                violations.push({ file: path.relative(repoRoot, fullPath), match: m });
              }
            }
          }
        }
      }
    }

    scanDir(srcDir);
    expect(violations).toEqual([]);
  });

  it('Canonical V7 Machine Contract must be unique, valid, and match version 7.0.0', () => {
    const contractPath = path.join(repoRoot, '.agents', 'config', 'control_plane_contract.json');
    expect(fs.existsSync(contractPath)).toBe(true);

    const redundantPath = path.join(repoRoot, '.agents', 'config', 'control_plane_v7_contract.json');
    expect(fs.existsSync(redundantPath)).toBe(false);

    const contract = JSON.parse(fs.readFileSync(contractPath, 'utf-8'));
    expect(contract.control_plane_version).toBe('7.0.0');
    expect([5, 'Schema 5 Canonical']).toContain(contract.goal_contract_schema);
    expect(Object.keys(contract.public_actions).length).toBe(18);
    expect(Object.keys(contract.internal_packet_generators).sort()).toEqual([
      'evaluator-packet',
      'executor-packet',
      'final-evaluator-packet',
      'planner-packet',
      'task-diff'
    ]);
    expect(Object.keys(contract.diagnostic_tools).length).toBe(3);
    expect(contract.loop_states.length).toBe(7);
    expect(contract.terminal_states.length).toBe(5);
    expect(contract.task_states.length).toBe(9);
    expect(Object.keys(contract.receipt_schemas).length).toBe(6);
  });
});
