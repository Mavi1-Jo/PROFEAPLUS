/**
 * PROFEA-665: toda llamada de la aplicación a un modelo pasa por AulaGuard.
 * Si alguien llama al proveedor por fuera de esa frontera, esta prueba lo delata.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve(__dirname, "../../src");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const files = sources(SRC).map((full) => ({
  file: path.relative(SRC, full).split(path.sep).join("/"),
  code: readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""),
}));
const matching = (pattern: RegExp) => files.filter((f) => pattern.test(f.code)).map((f) => f.file).sort();

describe("PROFEA-665: frontera universal de AulaGuard", () => {
  it("solo AulaGuard (y el banco de pruebas de modelos) invoca el acceso al proveedor", () => {
    expect(matching(/import\s+(?!type\b)\{[^}]*(?<!type\s)\brunAiGateway\b(?!\s+as)[^}]*\}\s*from\s*["'][^"']*provider-gateway["']/)).toEqual([
      "lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.ts",
      "lib/ai-orchestrator-economics/benchmark/gateway-adapter.ts",
    ]);
  });

  it("solo el acceso al proveedor usa el transporte o el SDK del modelo", () => {
    expect(matching(/\bexecuteGovernedVercelGatewayTransport\s*\(|\.models\.generateContent\s*\(/)).toEqual([
      "lib/ai-orchestration/vercel-ai-gateway-transport.ts",
      "lib/ai/provider-gateway.ts",
    ]);
  });

  it("el banco de pruebas de modelos no se usa desde la aplicación", () => {
    expect(matching(/from\s*["'][^"']*benchmark\/gateway-adapter["']/).filter((f) => f.startsWith("app/") || f.startsWith("components/"))).toEqual([]);
  });
});
