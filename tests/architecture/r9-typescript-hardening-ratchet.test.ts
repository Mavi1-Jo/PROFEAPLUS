import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const H13_GOVERNED_FILES = [
  "src/app/actions/completion-07-usage-errors.test.ts",
  "src/app/actions/grading.test.ts",
  "src/app/actions/grading.ts",
  "src/app/actions/memory-behavioral.test.ts",
  "src/app/actions/report.ts",
  "src/app/actions/style-behavioral.test.ts",
  "src/app/actions/test-prep.ts",
  "src/lib/ai-orchestration/aulaguard/aulaguard-final-programmatic-assurance.test.ts",
  "src/lib/ai-orchestration/aulaguard/red-team/corpus.ts",
  "src/lib/ai-orchestration/aulaguard/red-team/red-team-runner.ts",
  "src/lib/ai-orchestration/operation-contract.test.ts",
  "src/lib/ai-orchestration/promotion-activation/promotion-executor.ts",
  "src/lib/ai/provider-gateway.ts",
  "src/lib/ai/token-cost-estimator.test.ts",
];

const H15_GOVERNED_FILES = [
  "src/lib/multimodal/pdf-extractor.ts",
  "src/lib/ai/provider-gateway.test.ts",
];

const H10_GOVERNED_FILES = [
  "src/app/actions/admin-aiorch.ts",
  "src/app/actions/bulk-students.ts",
  "src/app/actions/courses.ts",
  "src/app/actions/evidence-center.ts",
  "src/app/actions/google-classroom.ts",
  "src/app/actions/messages.ts",
  "src/app/actions/question-bank.ts",
  "src/app/actions/reinforcement.ts",
  "src/app/actions/resources.ts",
];

describe("R9 Architecture Ratchet: TypeScript Hardening & Safe Error Sinks", () => {
  describe("H-13 Ratchet: Strict Typing (zero 'as any', zero 'as unknown as', zero '<any>')", () => {
    it("enforces zero 'as any' across all 14 governed H-13 files", () => {
      let totalAsAny = 0;
      const fileCounts: Record<string, number> = {};

      for (const relPath of H13_GOVERNED_FILES) {
        const fullPath = path.resolve(process.cwd(), relPath);
        expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);

        const content = fs.readFileSync(fullPath, "utf8");
        const matches = content.match(/\bas\s+any\b/g);
        const count = matches ? matches.length : 0;
        fileCounts[relPath] = count;
        totalAsAny += count;
      }

      expect(totalAsAny, `Found 'as any' occurrences: ${JSON.stringify(fileCounts)}`).toBe(0);
    });

    it("enforces zero 'as unknown as' across all 14 governed H-13 files (R9_DOUBLE_CAST_RATCHET)", () => {
      let totalAsUnknownAs = 0;
      const fileCounts: Record<string, number> = {};

      for (const relPath of H13_GOVERNED_FILES) {
        const fullPath = path.resolve(process.cwd(), relPath);
        expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);

        const content = fs.readFileSync(fullPath, "utf8");
        const matches = content.match(/as\s+unknown\s+as\b/g);
        const count = matches ? matches.length : 0;
        fileCounts[relPath] = count;
        totalAsUnknownAs += count;
      }

      expect(totalAsUnknownAs, `Found 'as unknown as' occurrences: ${JSON.stringify(fileCounts)}`).toBe(0);
    });

    it("enforces zero '<any>' across all 14 governed H-13 files", () => {
      let totalLtAny = 0;
      const fileCounts: Record<string, number> = {};

      for (const relPath of H13_GOVERNED_FILES) {
        const fullPath = path.resolve(process.cwd(), relPath);
        expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);

        const content = fs.readFileSync(fullPath, "utf8");
        const matches = content.match(/<any>/g);
        const count = matches ? matches.length : 0;
        fileCounts[relPath] = count;
        totalLtAny += count;
      }

      expect(totalLtAny, `Found '<any>' occurrences: ${JSON.stringify(fileCounts)}`).toBe(0);
    });

    it("verifies the governed scope matches exactly 14 files", () => {
      expect(H13_GOVERNED_FILES.length).toBe(14);
    });
  });

  describe("H-15 Ratchet: Zero @ts-expect-error in Governed Files", () => {
    it("enforces zero @ts-expect-error in governed files", () => {
      for (const relPath of H15_GOVERNED_FILES) {
        const fullPath = path.resolve(process.cwd(), relPath);
        expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);

        const content = fs.readFileSync(fullPath, "utf8");
        const matches = content.match(/@ts-expect-error/g);
        expect(matches ? matches.length : 0, `Expected 0 @ts-expect-error in ${relPath}`).toBe(0);
      }
    });

    it("preserves exactly 6 external test suppressions in out-of-scope tests/**", () => {
      function findTsExpectErrorInDir(dir: string): number {
        let count = 0;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            count += findTsExpectErrorInDir(full);
          } else if (/\.(ts|tsx)$/.test(entry.name)) {
            if (entry.name === "r9-typescript-hardening-ratchet.test.ts") continue;
            const content = fs.readFileSync(full, "utf8");
            const matches = content.match(/\/\/\s*@ts-expect-error/g);
            if (matches) count += matches.length;
          }
        }
        return count;
      }

      const testsDir = path.resolve(process.cwd(), "tests");
      const externalCount = findTsExpectErrorInDir(testsDir);
      expect(externalCount, "External test suppressions must remain unchanged at 6").toBe(6);
    });
  });

  describe("H-10 Ratchet: Safe Client Error Boundaries (No Raw DB Leakage)", () => {
    it("enforces that none of the 9 governed files return raw error.message directly", () => {
      const rawErrorReturnPattern = /return\s*\{[^}]*error:\s*(?:error|dbError|supabaseError|postgresError)\.message/g;

      for (const relPath of H10_GOVERNED_FILES) {
        const fullPath = path.resolve(process.cwd(), relPath);
        expect(fs.existsSync(fullPath), `File must exist: ${relPath}`).toBe(true);

        const content = fs.readFileSync(fullPath, "utf8");
        const matches = content.match(rawErrorReturnPattern);
        expect(
          matches,
          `Governed file ${relPath} contains raw error returns: ${JSON.stringify(matches)}`
        ).toBeNull();
      }
    });
  });
});
