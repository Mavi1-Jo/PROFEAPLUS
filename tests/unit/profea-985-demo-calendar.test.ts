import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

describe("PROFEA-985: demo en modo oscuro y calendario en teléfono", () => {
  it("cada color del flujo de la demo tiene variante oscura", () => {
    const colors = readFileSync("src/components/demo/demo-workflow-timeline.tsx", "utf8").split("\n").filter((l) => l.trim().startsWith('color: "'));
    expect(colors).toHaveLength(9);
    expect(colors.filter((l) => !/dark:text-/.test(l))).toEqual([]);
  });

  it("los botones del calendario pueden pasar a otra línea", () => {
    const src = readFileSync("src/components/calendar/teacher-calendar-view.tsx", "utf8");
    expect(src).toContain('className="flex flex-wrap items-center gap-2"');
  });
});
