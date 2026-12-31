import { describe, it, expect } from "vitest";
import { mapEvaluationsToEvents } from "@/lib/calendar/teacher-calendar-service";

// PROFEA-91: el calendario no muestra el estado interno en inglés.
describe("PROFEA-91 estado de la evaluación en el calendario", () => {
  it("escribe el estado en español", () => {
    const [ev] = mapEvaluationsToEvents([
      { id: "e1", title: "Prueba", status: "closed", created_at: "2026-12-01T00:00:00Z" },
    ] as never);
    expect(ev.description).toContain("Estado: Cerrada");
    expect(ev.description).not.toContain("closed");
  });
});
