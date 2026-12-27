/**
 * PROFEA-968: medicion de calidad de la IA. No es parte de `npm test`: llama a modelos
 * reales y gasta creditos del AI Gateway.
 */
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/calidad-ia/**/*.calidad.ts"],
    testTimeout: 600_000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./tests/mocks/server-only.ts"),
    },
  },
});
