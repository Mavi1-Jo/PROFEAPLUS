/**
 * MF04 piloto (Owner, 30-12): el ciclo de automatizaciones corre una vez al día por cron de Vercel
 * (plan Hobby: máximo una vez al día). Esta prueba evita que el cron se pierda o apunte a otra ruta.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const raiz = join(__dirname, "..", "..");

describe("cron diario de automatizaciones", () => {
  const config = JSON.parse(readFileSync(join(raiz, "vercel.json"), "utf8")) as {
    crons?: { path: string; schedule: string }[];
  };

  it("vercel.json programa /api/cron/automatizaciones una vez al día", () => {
    const cron = config.crons?.find((c) => c.path === "/api/cron/automatizaciones");
    expect(cron).toBeTruthy();
    const [min, hora, dia, mes, semana] = cron!.schedule.split(" ");
    expect(/^\d+$/.test(min) && /^\d+$/.test(hora)).toBe(true);
    expect([dia, mes, semana]).toEqual(["*", "*", "*"]);
  });

  it("toda ruta programada existe en la aplicación", () => {
    for (const c of config.crons ?? []) {
      expect(existsSync(join(raiz, "src/app", c.path, "route.ts")), c.path).toBe(true);
    }
  });
});
