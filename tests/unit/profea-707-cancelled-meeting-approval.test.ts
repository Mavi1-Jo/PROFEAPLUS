import { describe, expect, it } from "vitest";
import { approveMinutesService } from "@/lib/domains/meetings/meeting-service";
import { createFakeDb } from "../helpers/fake-supabase";

// PROFEA-707: la minuta de una reunión cancelada no se aprueba, y aprobar nunca "revive" una cancelada.
const minutes = { data: { summary: "Resumen", agreements: [], approved_at: null }, error: null };
const db = (status: string) =>
  createFakeDb((c) =>
    c.table === "parent_meetings" && c.op === "select"
      ? { data: { id: "m1", course_id: "c1", status }, error: null }
      : c.table === "parent_meeting_minutes" && c.op === "select"
        ? minutes
        : undefined,
  );

describe("PROFEA-707 aprobación de minuta y reunión cancelada", () => {
  it("rechaza la aprobación sin escribir nada", async () => {
    const cancelled = db("cancelada");
    await expect(approveMinutesService(cancelled.db, "user-1", "m1", true)).rejects.toThrow(/cancelada/);
    expect(cancelled.calls.some((c) => c.op === "update")).toBe(false);
  });

  it("solo marca como realizada una reunión que sigue convocada", async () => {
    const ok = db("convocada");
    await approveMinutesService(ok.db, "user-1", "m1", true);
    const update = ok.calls.find((c) => c.table === "parent_meetings" && c.op === "update")!;
    expect(update.filters).toContainEqual(["status", "convocada"]);
  });
});
