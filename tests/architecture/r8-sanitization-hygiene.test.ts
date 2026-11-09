import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { isAiCreditsUiEnabled, isAiCreditsEnforcementEnabled } from "@/lib/ai-credits-rollout";

describe("R8.1: Repository, Docs & Toolchain Hygiene Certification", () => {
  // ── P1-05: Portable Tracked Paths & Synthetic Test Fixtures ────────────
  it("P1-05: verifies no tracked files contain personal Windows user paths or unverified fixtures", () => {
    const trackedFiles = execSync("git ls-files", { encoding: "utf8" })
      .split(/\r?\n/)
      .filter(Boolean);

    // Generalized pattern matching drive letter + Users + username path (excluding test-user fixtures)
    const forbiddenPathPattern = /[C-Z]:[\/\\]+Users[\/\\]+(?!test-user\b)[a-zA-Z0-9_.-]+/i;

    const pathViolations: string[] = [];

    for (const file of trackedFiles) {
      if (file.includes("r8-sanitization-hygiene.test.ts")) continue;
      if (!fs.existsSync(file)) continue;

      const fileContent = fs.readFileSync(file, "utf8");

      if (forbiddenPathPattern.test(fileContent)) {
        pathViolations.push(file);
      }
    }

    expect(pathViolations).toEqual([]);

    // Check pilot checklist uses synthetic example.invalid fixture
    const pilotChecklistPath = path.join(process.cwd(), "docs/PILOT_MANUAL_CHECKLIST.md");
    if (fs.existsSync(pilotChecklistPath)) {
      const checklistContent = fs.readFileSync(pilotChecklistPath, "utf8");
      expect(checklistContent).toContain("docente.piloto@example.invalid");
      expect(checklistContent).not.toContain("soporte@profeaplus.com");
    }
  });

  // ── P2-11: Monthly Credit Grants Failure Semantics ─────────────────────
  it("P2-11: verifies runMonthlyAiCreditGrants returns ok:false on candidate query failure", () => {
    const grantsPath = path.join(process.cwd(), "src/lib/ai-credits-monthly-grants.ts");
    const content = fs.readFileSync(grantsPath, "utf8");

    expect(content).toMatch(/export type MonthlyGrantJobResult = \{\s*ok: boolean;/);
    expect(content).toMatch(/if \(queryError\) \{[\s\S]*?return \{\s*ok: false,/);
  });

  // ── P2-12: Historical AI Credit Documentation ──────────────────────────
  it("P2-12: verifies historical operational runbooks are clearly marked obsolete", () => {
    const runbookPath = path.join(process.cwd(), "docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md");
    const checklistPath = path.join(process.cwd(), "docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md");

    expect(fs.existsSync(runbookPath)).toBe(true);
    expect(fs.existsSync(checklistPath)).toBe(true);

    const runbook = fs.readFileSync(runbookPath, "utf8");
    const checklist = fs.readFileSync(checklistPath, "utf8");

    expect(runbook).toContain("HISTÓRICO / OBSOLETO");
    expect(runbook).toContain("Los Créditos IA están permanentemente deshabilitados en Profe A+");

    expect(checklist).toContain("HISTÓRICO / OBSOLETO");
    expect(checklist).toContain("Los Créditos IA están permanentemente deshabilitados en Profe A+");
  });

  // ── P2-19: Versioned CI Workflow ───────────────────────────────────────
  it("P2-19: verifies .github/workflows/ci.yml exists with required quality gates and least privilege", () => {
    const ciPath = path.join(process.cwd(), ".github/workflows/ci.yml");
    expect(fs.existsSync(ciPath)).toBe(true);

    const ciContent = fs.readFileSync(ciPath, "utf8");
    expect(ciContent).toContain('node-version: "24"');
    expect(ciContent).toContain("npm ci");
    expect(ciContent).toContain("npm run test:types");
    expect(ciContent).toContain("npm run lint");
    expect(ciContent).toContain("npm test");
    expect(ciContent).toContain("npm run build");
    expect(ciContent).toContain("supabase start");
    expect(ciContent).toContain("supabase db reset --local --no-seed");
    expect(ciContent).toContain("npm run test:real-db");
    expect(ciContent).toContain("supabase stop --no-backup");
    expect(ciContent.replace(/\r\n/g, "\n")).toContain("permissions:\n  contents: read");
    expect(ciContent).not.toContain("production");
    expect(ciContent).not.toContain("deploy");
  });

  // ── H-08: Node Version Pin ─────────────────────────────────────────────
  it("H-08: verifies .nvmrc matches the Node 24 major version", () => {
    const nvmrcPath = path.join(process.cwd(), ".nvmrc");
    expect(fs.existsSync(nvmrcPath)).toBe(true);

    const raw = fs.readFileSync(nvmrcPath, "utf8");
    expect(raw.trim()).toBe("24");
    expect(raw).not.toContain("`n");
  });

  // ── H-09: Claude Local Settings Ignored & Untracked ────────────────────
  it("H-09: verifies .claude/settings.local.json is untracked and ignored", () => {
    const gitignorePath = path.join(process.cwd(), ".gitignore");
    const gitignoreContent = fs.readFileSync(gitignorePath, "utf8");
    expect(gitignoreContent).toContain(".claude/settings.local.json");

    const tracked = execSync("git ls-files .claude/settings.local.json", { encoding: "utf8" }).trim();
    expect(tracked).toBe("");
  });

  // ── H-18: Dependabot Configuration ─────────────────────────────────────
  it("H-18: verifies .github/dependabot.yml exists with weekly npm schedule without auto-merge", () => {
    const depPath = path.join(process.cwd(), ".github/dependabot.yml");
    expect(fs.existsSync(depPath)).toBe(true);

    const depContent = fs.readFileSync(depPath, "utf8");
    expect(depContent).toContain('package-ecosystem: "npm"');
    expect(depContent).toContain('interval: "weekly"');
    expect(depContent).not.toContain("auto-merge");
  });

  // ── H-21 / H-22: Dead AI Credit Code Invariants ────────────────────────
  it("H-21 / H-22: verifies dead credit code is not reactivated, flags remain false, and wallet UI absent", () => {
    expect(isAiCreditsUiEnabled()).toBe(false);
    expect(isAiCreditsEnforcementEnabled()).toBe(false);

    const rechargesActionPath = path.join(process.cwd(), "src/app/actions/ai-credit-recharges.ts");
    const rechargesContent = fs.readFileSync(rechargesActionPath, "utf8");
    expect(rechargesContent).toContain("throw new Error");
    expect(rechargesContent).toMatch(/deshabilitado/i);

    const barPath = path.join(process.cwd(), "src/components/ai-credits/ai-credits-bar.tsx");
    const barContent = fs.readFileSync(barPath, "utf8");
    expect(barContent).toContain("return null;");
  });
});
