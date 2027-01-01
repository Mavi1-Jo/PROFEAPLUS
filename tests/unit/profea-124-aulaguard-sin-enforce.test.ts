import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_AULAGUARD_MODE } from "@/lib/ai-orchestration/aulaguard/constants";
import { DEFAULT_AULAGUARD_INTEGRATION_MODE } from "@/lib/ai-orchestration/aulaguard/integration/constants";
import {
  AULAGUARD_FORCE_OBSERVE_ONLY,
  DEFAULT_AULAGUARD_ROLLOUT_STAGE,
} from "@/lib/ai-orchestration/aulaguard/operational-evidence/constants";

// PROFEA-124: AulaGuard solo observa, registra y simula. Activar "enforce" requiere decisión del Owner.

const sources = (readdirSync("src", { recursive: true }) as string[])
  .map((file) => join("src", file))
  .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(file, "utf8") }));

const lines = (filter: (s: { file: string; code: string }) => boolean) =>
  sources.filter(filter).flatMap(({ file, code }) => code.split("\n").map((line, i) => ({ at: `${file}:${i + 1}`, line })));

const ENFORCE_LITERAL = /["'`]enforce(_internal|_limited|_all)?["'`]/;
/** Declarar el tipo o comparar contra el valor no activa nada. */
const DECLARATION_OR_COMPARISON = /^\s*\|\s*["']enforce|[!=]==\s*["']enforce/;

describe("PROFEA-124: AulaGuard sin enforcement", () => {
  it("los modos por defecto son de observación", () => {
    expect(DEFAULT_AULAGUARD_MODE).toBe("shadow");
    expect(DEFAULT_AULAGUARD_INTEGRATION_MODE).toBe("observe_only");
    expect(DEFAULT_AULAGUARD_ROLLOUT_STAGE).toBe("shadow_all");
    expect(AULAGUARD_FORCE_OBSERVE_ONLY).toBe(true);
  });

  it("ningún código de producción que use AulaGuard activa el modo enforce", () => {
    const found = lines(({ file, code }) => /aulaguard/i.test(file) || /aulaguard/i.test(code))
      .filter(({ line }) => ENFORCE_LITERAL.test(line) && !DECLARATION_OR_COMPARISON.test(line));
    expect(found).toEqual([]);
  });

  it("ningún código de producción asigna un modo o etapa enforce, ni marca enforcement activo", () => {
    const found = lines(() => true).filter(
      ({ line }) =>
        !/^\s*(export\s+)?type\s/.test(line) && /\b\w*(mode|stage)\s*[:=]\s*["'`]enforce/i.test(line) ||
        /\benforcement(Active|Allowed)\s*[:=]\s*true/.test(line),
    );
    expect(found).toEqual([]);
  });
});
