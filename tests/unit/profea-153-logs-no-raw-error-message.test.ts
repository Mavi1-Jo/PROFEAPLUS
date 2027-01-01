import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

// PROFEA-153: los registros del servidor no deben llevar el mensaje ni la traza de un error (pueden traer datos
// de la base, del proveedor o del usuario). Se registra el tipo (safeErrorInfo) o un código, nunca `.message`.
// Complementa tests/integration/stage19-raw-pii-logging-elimination.test.ts, que prueba rutas concretas.

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe("PROFEA-153: ningún console.* del código de producto imprime .message ni .stack de un error", () => {
  const offenders: string[] = [];
  for (const file of sourceFiles("src")) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/console\.(?:error|warn|log|info)\(/g)) {
      const start = m.index ?? 0;
      const end = text.indexOf(");", start);
      const call = text.slice(start, end === -1 ? start + 400 : end + 2);
      if (/\.(?:message|stack)\b/.test(call)) {
        offenders.push(`${file}:${text.slice(0, start).split("\n").length}`);
      }
    }
  }
  it("no hay llamadas que lo hagan", () => {
    expect(offenders).toEqual([]);
  });
});
