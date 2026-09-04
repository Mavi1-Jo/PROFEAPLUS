import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import fs from "fs";

function checkGitIgnoreBatch(paths: string[]): Set<string> {
  try {
    const out = execSync(`git check-ignore --no-index ${paths.map((p) => `"${p}"`).join(" ")}`, {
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
  // Ephemeral test/build
  "test-results/report.json",
  "playwright-report/index.html",
  "blob-report/blob.json",
  "coverage/lcov.info",
  ".next/server/app-paths-manifest.json",
  // Ephemeral execution / attack
  "attack-results-2026-08-24.jsonl",
  "execution-result-stage12.json",
  "network-events-pilot.jsonl",
  "observed-rsc-exchanges-c06.jsonl",
  "oracle-results-verifier.jsonl",
  "playwright-c06-r3-report-123.json",
  "playwright-c06-r3-stdout-456.txt",
  "playwright-c06-r3-stderr-789.txt",
  // Transient Control-Plane Runtime & CP7 evidence (ignored = true)
  ".profea-loop/state.json",
  ".profea-loop/goals/example.json",
  ".profea-loop/evidence/review-sample.json",
  ".profea-closure/acceptance-journal.json",
  ".profea-closure/evidence/example.json",
  ".profea-closure/baseline/example.json",
  "PROFEA_CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_2026-09-02.zip",
  "PROFEA_CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_2026-09-02.zip.sha256",
  "CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_MANIFEST.json",
  "AGH_P0_ANTIGRAVITY_HYGIENE_INVENTORY.json",
  "AGH_P1_DELETE_AGENTS_TEST_RESULTS.json",
  "AGH_P1_FINAL_REPOSITORY_INVENTORY.json",
  "supabase/.branches/temp-branch",
  ".claude/settings.local.json",
  // Durable Governance & Constitution (ignored = false)
  "AGENTS.md",
  ".agents/rules/10-typescript-next.md",
  ".agents/rules/profea-100-closure.md",
  ".agents/config/control_plane_contract.json",
  ".agents/scripts/profea-loop-controller.mjs",
  ".profea-closure/MASTER_REQUIREMENTS.json",
  "tools/profea-closure/state.mjs",
  // Product Plane (ignored = false)
  "src/app/page.tsx",
  "src/lib/ai/provider-gateway.ts",
  "tests/architecture/completion-11-security-headers.test.ts",
  "tests/integration/stage06-test-prep.test.ts",
  "supabase/migrations/20260823000000_postaudit_explicit_data_api_grants.sql",
  "package.json",
  "next.config.ts"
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

  it("3. Transient control-plane runtime and historical CP7 evidence are ignored by Git", () => {
    expect(isIgnoredByGit(".profea-loop/state.json")).toBe(true);
    expect(isIgnoredByGit(".profea-loop/goals/example.json")).toBe(true);
    expect(isIgnoredByGit(".profea-loop/evidence/review-sample.json")).toBe(true);
    expect(isIgnoredByGit(".profea-closure/acceptance-journal.json")).toBe(true);
    expect(isIgnoredByGit(".profea-closure/evidence/example.json")).toBe(true);
    expect(isIgnoredByGit(".profea-closure/baseline/example.json")).toBe(true);
    expect(isIgnoredByGit("PROFEA_CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_2026-09-02.zip")).toBe(true);
    expect(isIgnoredByGit("PROFEA_CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_2026-09-02.zip.sha256")).toBe(true);
    expect(isIgnoredByGit("CP7_P0_FINAL_EXTERNAL_RECERTIFICATION_MANIFEST.json")).toBe(true);
    expect(isIgnoredByGit("AGH_P0_ANTIGRAVITY_HYGIENE_INVENTORY.json")).toBe(true);
    expect(isIgnoredByGit("AGH_P1_DELETE_AGENTS_TEST_RESULTS.json")).toBe(true);
    expect(isIgnoredByGit("AGH_P1_FINAL_REPOSITORY_INVENTORY.json")).toBe(true);
    expect(isIgnoredByGit("supabase/.branches/temp-branch")).toBe(true);
    expect(isIgnoredByGit(".claude/settings.local.json")).toBe(true);
  });

  it("4. Canonical governance roots, contract, controller, and MASTER_REQUIREMENTS remain visible and NOT ignored", () => {
    expect(isIgnoredByGit("AGENTS.md")).toBe(false);
    expect(isIgnoredByGit(".agents/rules/10-typescript-next.md")).toBe(false);
    expect(isIgnoredByGit(".agents/rules/profea-100-closure.md")).toBe(false);
    expect(isIgnoredByGit(".agents/config/control_plane_contract.json")).toBe(false);
    expect(isIgnoredByGit(".agents/scripts/profea-loop-controller.mjs")).toBe(false);
    expect(isIgnoredByGit(".profea-closure/MASTER_REQUIREMENTS.json")).toBe(false);
    expect(isIgnoredByGit("tools/profea-closure/state.mjs")).toBe(false);
  });

  it("5. Product code, tests, and database migrations remain visible and NOT ignored", () => {
    expect(isIgnoredByGit("src/app/page.tsx")).toBe(false);
    expect(isIgnoredByGit("src/lib/ai/provider-gateway.ts")).toBe(false);
    expect(isIgnoredByGit("tests/architecture/completion-11-security-headers.test.ts")).toBe(false);
    expect(isIgnoredByGit("tests/integration/stage06-test-prep.test.ts")).toBe(false);
    expect(isIgnoredByGit("supabase/migrations/20260823000000_postaudit_explicit_data_api_grants.sql")).toBe(false);
    expect(isIgnoredByGit("package.json")).toBe(false);
    expect(isIgnoredByGit("next.config.ts")).toBe(false);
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
      "*.zip",
      "scratch/",
      "tmp/",
      "temp/",
      "results/",
      "evidence/",
      ".agents",
      ".agents/",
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
