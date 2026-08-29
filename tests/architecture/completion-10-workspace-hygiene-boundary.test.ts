import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import fs from "fs";

function checkGitIgnoreBatch(paths: string[]): Set<string> {
  try {
    const out = execSync(`git check-ignore ${paths.map((p) => `"${p}"`).join(" ")}`, {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });
    return new Set(
      out
        .split("\n")
        .map((l) => l.trim().replace(/\\/g, "/"))
        .filter(Boolean)
    );
  } catch (err: unknown) {
    const errorWithStdout = err as { stdout?: string | Buffer };
    const out = errorWithStdout?.stdout ? String(errorWithStdout.stdout) : "";
    return new Set(
      out
        .split("\n")
        .map((l) => l.trim().replace(/\\/g, "/"))
        .filter(Boolean)
    );
  }
}

const ALL_PATHS_TO_CHECK = [
  "test-results/report.json",
  "playwright-report/index.html",
  "blob-report/blob.json",
  "coverage/lcov.info",
  ".next/server/app-paths-manifest.json",
  "attack-results-2026-08-24.jsonl",
  "execution-result-stage12.json",
  "network-events-pilot.jsonl",
  "observed-rsc-exchanges-c06.jsonl",
  "oracle-results-verifier.jsonl",
  "playwright-c06-r3-report-123.json",
  "playwright-c06-r3-stdout-456.txt",
  "playwright-c06-r3-stderr-789.txt",
  ".agents/rules/profea-100-closure.md",
  ".agents/scripts/profea-loop-controller.mjs",
  ".profea-loop/state.json",
  ".profea-loop/evidence/review-sample.json",
  ".profea-closure/state.json",
  "tools/profea-closure/state.mjs",
  "src/app/page.tsx",
  "src/lib/ai/provider-gateway.ts",
  "tests/architecture/completion-11-security-headers.test.ts",
  "tests/integration/stage06-test-prep.test.ts",
  "supabase/migrations/20260823000000_postaudit_explicit_data_api_grants.sql",
  "package.json",
  "next.config.ts",
  "PROFEAPLUS_STAGE01_CLOSURE_ENGINE_EVIDENCE.zip",
  "PROFEAPLUS_STAGE01_CLOSURE_ENGINE_EVIDENCE.zip.sha256"
];

const ignoredSet = checkGitIgnoreBatch(ALL_PATHS_TO_CHECK);

function isIgnoredByGit(relPath: string): boolean {
  return ignoredSet.has(relPath.replace(/\\/g, "/"));
}

describe("PA10 — Completion 10 Workspace Hygiene Boundary & Gitignore Architecture", () => {
  it("1. Approved ephemeral testing & runner artifacts are ignored by Git", () => {
    expect(isIgnoredByGit("test-results/report.json")).toBe(true);
    expect(isIgnoredByGit("playwright-report/index.html")).toBe(true);
    expect(isIgnoredByGit("blob-report/blob.json")).toBe(true);
    expect(isIgnoredByGit("coverage/lcov.info")).toBe(true);
    expect(isIgnoredByGit(".next/server/app-paths-manifest.json")).toBe(true);
  });

  it("2. Approved ephemeral execution, attack, and oracle artifact patterns are ignored by Git", () => {
    expect(isIgnoredByGit("attack-results-2026-08-24.jsonl")).toBe(true);
    expect(isIgnoredByGit("execution-result-stage12.json")).toBe(true);
    expect(isIgnoredByGit("network-events-pilot.jsonl")).toBe(true);
    expect(isIgnoredByGit("observed-rsc-exchanges-c06.jsonl")).toBe(true);
    expect(isIgnoredByGit("oracle-results-verifier.jsonl")).toBe(true);
    expect(isIgnoredByGit("playwright-c06-r3-report-123.json")).toBe(true);
    expect(isIgnoredByGit("playwright-c06-r3-stdout-456.txt")).toBe(true);
    expect(isIgnoredByGit("playwright-c06-r3-stderr-789.txt")).toBe(true);
  });

  it("3. Canonical governance roots (.agents, .profea-loop, .profea-closure) remain visible and NOT ignored", () => {
    expect(isIgnoredByGit(".agents/rules/profea-100-closure.md")).toBe(false);
    expect(isIgnoredByGit(".agents/scripts/profea-loop-controller.mjs")).toBe(false);
    expect(isIgnoredByGit(".profea-loop/state.json")).toBe(false);
    expect(isIgnoredByGit(".profea-loop/evidence/review-sample.json")).toBe(false);
    expect(isIgnoredByGit(".profea-closure/state.json")).toBe(false);
    expect(isIgnoredByGit("tools/profea-closure/state.mjs")).toBe(false);
  });

  it("4. Product code, tests, and database migrations remain visible and NOT ignored", () => {
    expect(isIgnoredByGit("src/app/page.tsx")).toBe(false);
    expect(isIgnoredByGit("src/lib/ai/provider-gateway.ts")).toBe(false);
    expect(isIgnoredByGit("tests/architecture/completion-11-security-headers.test.ts")).toBe(false);
    expect(isIgnoredByGit("tests/integration/stage06-test-prep.test.ts")).toBe(false);
    expect(isIgnoredByGit("supabase/migrations/20260823000000_postaudit_explicit_data_api_grants.sql")).toBe(false);
    expect(isIgnoredByGit("package.json")).toBe(false);
    expect(isIgnoredByGit("next.config.ts")).toBe(false);
  });

  it("5. Canonical evidence packages (ZIP/sha256) are NOT ignored", () => {
    expect(isIgnoredByGit("PROFEAPLUS_STAGE01_CLOSURE_ENGINE_EVIDENCE.zip")).toBe(false);
    expect(isIgnoredByGit("PROFEAPLUS_STAGE01_CLOSURE_ENGINE_EVIDENCE.zip.sha256")).toBe(false);
  });

  it("6. .gitignore contains NO forbidden broad wildcard patterns", () => {
    const gitignoreContent = fs.readFileSync(".gitignore", "utf8");
    const lines = gitignoreContent.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

    const forbiddenPatterns = [
      "*.json",
      "*.jsonl",
      "*.txt",
      "*.tsv",
      "*.ts",
      "*.tsx",
      "*.md",
      "*.sql",
      "scratch/",
      "tmp/",
      "temp/",
      "results/",
      "evidence/",
      ".agents",
      ".agents/",
      ".profea-loop",
      ".profea-loop/",
      ".profea-closure",
      ".profea-closure/",
      ".profea-*",
      "supabase/",
      "tests/",
      "src/",
      "docs/",
    ];

    for (const forbidden of forbiddenPatterns) {
      expect(lines).not.toContain(forbidden);
    }
  });
});
