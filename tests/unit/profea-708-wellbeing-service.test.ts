import { describe, expect, it } from "vitest";
import {
  approveReferralService,
  canTransitionWellbeing,
  closeObservationService,
  containsClinicalOrSanctionLabel,
  createObservationService,
  saveReferralDraftService,
  validateObservationText,
} from "@/lib/domains/wellbeing/wellbeing-service";
import { createFakeDb } from "../helpers/fake-supabase";

const U = "user-1";

describe("PROFEA-708 servicio de convivencia", () => {
  it("transiciones: derivada solo desde borrador; cerrada es terminal", () => {
    expect(canTransitionWellbeing("registrada", "derivada")).toBe(false);
    expect(canTransitionWellbeing("derivacion_borrador", "derivada")).toBe(true);
    expect(canTransitionWellbeing("derivada", "registrada")).toBe(false);
    expect(canTransitionWellbeing("cerrada", "derivacion_borrador")).toBe(false);
  });

  it.each(["Tiene TDAH", "diagnóstico de depresión", "debe ser suspendido", "trastorno de conducta"])("rechaza rotulos clinicos o sanciones: %s", (t) => {
    expect(containsClinicalOrSanctionLabel(t)).toBe(true);
    expect(validateObservationText(t).ok).toBe(false);
  });

  it("acepta hechos observables y rechaza vacio o demasiado largo", () => {
    expect(validateObservationText("Empujó a un compañero en el recreo.").ok).toBe(true);
    expect(validateObservationText("   ").ok).toBe(false);
    expect(validateObservationText("a".repeat(2001)).ok).toBe(false);
  });

  it("crea un registro solo si el estudiante pertenece al docente (filtro por user_id)", async () => {
    const { db, calls } = createFakeDb((c) => {
      if (c.table === "students") return { data: { id: "s1", course_id: "c1" }, error: null };
      if (c.table === "wellbeing_observations" && c.op === "insert") return { data: { id: "w1", ...(c.payload as object) }, error: null };
    });
    const r = await createObservationService(db, U, { studentId: "s1", type: "convivencia", severity: "media", description: "Discusión en clase." });
    expect(r.id).toBe("w1");
    const studentCall = calls.find((c) => c.table === "students")!;
    expect(studentCall.filters).toContainEqual(["user_id", U]);
    expect((calls.find((c) => c.op === "insert")!.payload as { user_id: string }).user_id).toBe(U);
  });

  it("no crea registro de un estudiante ajeno", async () => {
    const { db, calls } = createFakeDb((c) => (c.table === "students" ? { data: null, error: { message: "nf" } } : undefined));
    await expect(createObservationService(db, U, { studentId: "x", type: "convivencia", severity: "baja", description: "Hecho." })).rejects.toThrow(/no autorizado/);
    expect(calls.some((c) => c.op === "insert")).toBe(false);
  });

  it("rechaza tipo/severidad invalidos y diagnosticos antes de tocar la base", async () => {
    const { db, calls } = createFakeDb(() => undefined);
    await expect(createObservationService(db, U, { studentId: "s", type: "x", severity: "baja", description: "h" })).rejects.toThrow();
    await expect(createObservationService(db, U, { studentId: "s", type: "otro", severity: "baja", description: "Tiene autismo" })).rejects.toThrow(/hechos observables/);
    expect(calls).toHaveLength(0);
  });

  it("aprobar sin confirmacion explicita del docente se rechaza (no hay aceptacion falsa)", async () => {
    const { db, calls } = createFakeDb(() => undefined);
    await expect(approveReferralService(db, U, "w1", false)).rejects.toThrow(/aprobación explícita/);
    expect(calls).toHaveLength(0);
  });

  it("solo un borrador puede aprobarse; un registro 'registrada' no", async () => {
    const { db, calls } = createFakeDb((c) => (c.op === "select" ? { data: { id: "w1", status: "registrada" }, error: null } : undefined));
    await expect(approveReferralService(db, U, "w1", true)).rejects.toThrow(/borrador/);
    expect(calls.some((c) => c.op === "update")).toBe(false);
  });

  it("aprobacion de borrador valido actualiza estado con el filtro de estado y de dueño", async () => {
    const { db, calls } = createFakeDb((c) =>
      c.op === "select"
        ? { data: { id: "w1", status: "derivacion_borrador", referral_to: "orientador", referral_draft: "Se observa..." }, error: null }
        : undefined,
    );
    await approveReferralService(db, U, "w1", true);
    const upd = calls.find((c) => c.op === "update")!;
    expect((upd.payload as { status: string }).status).toBe("derivada");
    expect(upd.filters).toEqual(expect.arrayContaining([["user_id", U], ["status", "derivacion_borrador"]]));
  });

  it("borrador de derivacion valida destino y texto; no desde cerrada", async () => {
    const { db } = createFakeDb((c) => (c.op === "select" ? { data: { id: "w1", status: "cerrada" }, error: null } : undefined));
    await expect(saveReferralDraftService(db, U, "w1", { referralTo: "marte", draft: "ok" })).rejects.toThrow(/Destino/);
    await expect(saveReferralDraftService(db, U, "w1", { referralTo: "orientador", draft: "diagnóstico de X" })).rejects.toThrow(/hechos observables/);
    await expect(saveReferralDraftService(db, U, "w1", { referralTo: "orientador", draft: "Se observa..." })).rejects.toThrow(/estado actual/);
  });

  it("cerrar un registro ya cerrado falla", async () => {
    const { db } = createFakeDb((c) => (c.op === "select" ? { data: { id: "w1", status: "cerrada" }, error: null } : undefined));
    await expect(closeObservationService(db, U, "w1")).rejects.toThrow(/cerrado/);
  });
});
