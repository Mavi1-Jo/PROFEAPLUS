import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import path from "path";

// PROFEA-118: el layout raíz ya agrega "| Profe A+"; una página no debe repetir la marca ni usar otra.
function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [full] : [];
  });
}

describe("PROFEA-118 títulos de pestaña", () => {
  it("ningún título de página repite la marca ni usa PROFEA", () => {
    const malos = pages(path.join(process.cwd(), "src/app")).flatMap((file) => {
      const source = readFileSync(file, "utf8");
      const start = source.indexOf("export const metadata");
      if (start === -1) return [];
      const match = source.slice(start).match(/\n  title: "([^"]*)"/);
      return match && /Profe A\+|PROFEA/.test(match[1]) ? [`${file}: ${match[1]}`] : [];
    });
    expect(malos).toEqual([]);
  });
});
