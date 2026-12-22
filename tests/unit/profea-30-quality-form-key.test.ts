import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

describe("PROFEA-30: el formulario del revisor no enviaba la clave de idempotencia", () => {
  it("el formulario del revisor envía la clave de idempotencia y la acción la usa", () => {
    expect(read("src/components/quality-checks/quality-check-form.tsx")).toContain('formData.set("idempotency_key"');
    expect(read("src/app/actions/quality-checks.ts")).toContain('formData.get("idempotency_key")');
  });
});
