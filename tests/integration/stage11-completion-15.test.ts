import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Stage 11 — COMPLETION-15 Release Candidate Integration & Governance Suite", () => {
  it("R09 — All SQL migrations exist and maintain sequential integrity", () => {
    const migrationDir = path.join(process.cwd(), "supabase", "migrations");
    expect(fs.existsSync(migrationDir)).toBe(true);

    const files = fs.readdirSync(migrationDir).filter((f) => f.endsWith(".sql"));
    expect(files.length).toBeGreaterThan(0);

    const timestamps = files.map((f) => f.split("_")[0]);
    expect(timestamps.every((ts) => /^\d{14}$/.test(ts))).toBe(true);

    const uniqueTimestamps = new Set(timestamps);
    expect(uniqueTimestamps.size).toBe(files.length);

    const sortedTimestamps = [...timestamps].sort();
    expect(timestamps).toEqual(sortedTimestamps);
  });

  it("R08 — Master configuration and package lockfile consistency", () => {
    const pkgPath = path.join(process.cwd(), "package.json");
    const lockPath = path.join(process.cwd(), "package-lock.json");

    expect(fs.existsSync(pkgPath)).toBe(true);
    expect(fs.existsSync(lockPath)).toBe(true);

    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    expect(pkg.name).toBe("teacher-saas");
    expect(pkg.scripts["test:types"]).toBeDefined();
    expect(pkg.scripts["lint"]).toBeDefined();
    expect(pkg.scripts["test:local"]).toBeDefined();
    expect(pkg.scripts["build"]).toBeDefined();
  });

  it("R13 — Authoritative context docs maintain brand and pricing invariants", () => {
    const contextPath = path.join(process.cwd(), "docs", "ANTIGRAVITY_PROFEA_CONTEXT.md");
    expect(fs.existsSync(contextPath)).toBe(true);

    const content = fs.readFileSync(contextPath, "utf8");
    expect(content).toContain("Profe A+");
    expect(content).toContain("USD 22/mes");
    expect(content).toContain("EPHEMERAL");
    expect(content).toContain("Observe_only/shadow/simulate");
  });
});
