/**
 * PROFEA-278: la memoria pedagógica queda desactualizada si el historial cambió después de escribirla.
 */
import { describe, expect, it } from "vitest";
import { memoryIsOutdated } from "@/lib/students/memory-freshness";

const written = "2026-12-20T12:00:00.000Z";

describe("PROFEA-278 — memoria desactualizada", () => {
  it("no avisa si todo el historial es anterior", () => {
    expect(memoryIsOutdated(written, [{ occurredAt: "2026-12-10T00:00:00Z" }, { occurredAt: "2026-12-01T00:00:00Z", changedAt: written }])).toBe(false);
  });

  it("avisa ante un antecedente nuevo", () => {
    expect(memoryIsOutdated(written, [{ occurredAt: "2026-12-21T00:00:00Z" }])).toBe(true);
  });

  it("avisa ante un antecedente antiguo que se modificó después, como una nota corregida", () => {
    expect(memoryIsOutdated(written, [{ occurredAt: "2026-12-10T00:00:00Z", changedAt: "2026-12-22T00:00:00Z" }])).toBe(true);
  });

  it("no inventa el aviso cuando falta la fecha", () => {
    expect(memoryIsOutdated(null, [{ occurredAt: "2026-12-21T00:00:00Z" }])).toBe(false);
    expect(memoryIsOutdated(written, [{ occurredAt: "" }])).toBe(false);
  });
});
