import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("PA01: Next.js Security Baseline & Architecture Guard", () => {
  const repoRoot = path.resolve(__dirname, "../..");
  const packageJsonPath = path.join(repoRoot, "package.json");
  const packageLockPath = path.join(repoRoot, "package-lock.json");

  it("enforces exact Next.js 16.2.11 active security baseline in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    expect(pkg.dependencies?.next).toBe("16.2.11");
  });

  it("enforces exact Next.js 16.2.11 in package-lock root and resolved packages", () => {
    const lock = JSON.parse(fs.readFileSync(packageLockPath, "utf8"));
    expect(lock.packages?.[""]?.dependencies?.next).toBe("16.2.11");
    expect(lock.packages?.["node_modules/next"]?.version).toBe("16.2.11");
  });

  it("preserves React and React DOM dependencies at exact 19.2.3 in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    expect(pkg.dependencies?.react).toBe("19.2.3");
    expect(pkg.dependencies?.["react-dom"]).toBe("19.2.3");
  });

  it("preserves React and React DOM resolved versions at exact 19.2.3 in package-lock.json", () => {
    const lock = JSON.parse(fs.readFileSync(packageLockPath, "utf8"));
    expect(lock.packages?.["node_modules/react"]?.version).toBe("19.2.3");
    expect(lock.packages?.["node_modules/react-dom"]?.version).toBe("19.2.3");
  });

  it("fails if Next.js is downgraded into the vulnerable range (e.g. 16.1.6)", () => {
    const vulnerableVersion = "16.1.6";
    const patchedTarget = "16.2.11";
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    expect(pkg.dependencies?.next).not.toBe(vulnerableVersion);
    expect(pkg.dependencies?.next).toBe(patchedTarget);
  });
});
