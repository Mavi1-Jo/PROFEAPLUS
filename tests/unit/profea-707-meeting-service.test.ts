import { describe, expect, it } from "vitest";
import {
  approveMinutesService,
  cancelMeetingService,
  canTransitionMeeting,
  createMeetingService,
  normalizeAgreements,
  recordResponseService,
  saveMinutesDraftService,
} from "@/lib/domains/meetings/meeting-service";
import { createFakeDb } from "../helpers/fake-supabase";

const U = "user-1";
const meetingRow = (status = "convocada") => ({ data: { id: "m1", course_id: "c1", status }, error: null });

describe("PROFEA-707 ciclo de reunion de apoderados", () => {
  it("transiciones de reunion", () => {
    expect(canTransitionMeeting("convocada", "realizada")).toBe(true);
    expect(canTransitionMeeting("realizada", "convocada")).toBe(false);
    expect(canTransitionMeeting("cancelada", "realizada")).toBe(false);
  });

  it("acuerdos: normaliza, exige texto y limita cantidad", () => {
    expect(normalizeAgreements([{ text: " Enviar guía ", responsible: "Profe", dueDate: "2027-01-10" }, { text: "Revisar" }])).toEqual([
      { text: "Enviar guía", responsible: "Profe", dueDate: "2027-01-10" },
      { text: "Revisar" },
    ]);
    expect(() => normalizeAgreements([{ text: "  " }])).toThrow(/texto/);
    expect(() => normalizeAgreements("x")).toThrow(/lista/);
    expect(() => normalizeAgreements(Array.from({ length: 21 }, () => ({ text: "a" })))).toThrow(/Máximo/);
    expect(normalizeAgreements([{ text: "a", dueDate: "mañana" }])).toEqual([{ text: "a" }]);
  });

  it("crea convocatoria solo en curso propio y con fecha valida", async () => {
    const { db } = createFakeDb((c) => (c.table === "courses" ? { data: null, error: null } : undefined));
    await expect(createMeetingService(db, U, { courseId: "x", title: "R1", scheduledAt: "2027-03-01T15:00:00Z" })).rejects.toThrow(/no autorizado/);
    await expect(createMeetingService(db, U, { courseId: "c1", title: "R1", scheduledAt: "no-fecha" })).rejects.toThrow(/Fecha/);
  });

  it("respuestas: solo en convocadas y para estudiantes del curso de la reunion", async () => {
    const closed = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow("realizada") : undefined));
    await expect(recordResponseService(closed.db, U, { meetingId: "m1", studentId: "s1", response: "asistira" })).rejects.toThrow(/convocadas/);

    const foreign = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow() : c.table === "students" ? { data: null, error: null } : undefined));
    await expect(recordResponseService(foreign.db, U, { meetingId: "m1", studentId: "s9", response: "asistira" })).rejects.toThrow(/curso/);

    const ok = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow() : c.table === "students" ? { data: { id: "s1" }, error: null } : undefined));
    await recordResponseService(ok.db, U, { meetingId: "m1", studentId: "s1", response: "no_asistira", note: " viaja " });
    const up = ok.calls.find((c) => c.op === "upsert")!;
    expect(up.payload).toMatchObject({ user_id: U, meeting_id: "m1", student_id: "s1", response: "no_asistira", note: "viaja" });
    await expect(recordResponseService(ok.db, U, { meetingId: "m1", studentId: "s1", response: "quizas" as never })).rejects.toThrow(/inválida/);
  });

  it("minuta: borrador editable hasta aprobarse; aprobada queda congelada", async () => {
    const frozen = createFakeDb((c) =>
      c.table === "parent_meetings" ? meetingRow() : c.table === "parent_meeting_minutes" && c.op === "select" ? { data: { id: "x", approved_at: "2027-01-01T00:00:00Z" }, error: null } : undefined,
    );
    await expect(saveMinutesDraftService(frozen.db, U, { meetingId: "m1", summary: "nuevo", agreements: [] })).rejects.toThrow(/aprobada/);
    expect(frozen.calls.some((c) => c.op === "upsert")).toBe(false);

    const draft = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow() : undefined));
    await saveMinutesDraftService(draft.db, U, { meetingId: "m1", summary: "Se acordó...", agreements: [{ text: "Enviar guía" }] });
    const up = draft.calls.find((c) => c.op === "upsert")!;
    expect(up.payload).toMatchObject({ user_id: U, meeting_id: "m1", summary: "Se acordó...", agreements: [{ text: "Enviar guía" }] });
    expect(up.payload).not.toHaveProperty("approved_at");
  });

  it("minuta de reunion cancelada o demasiado larga se rechaza", async () => {
    const cancelled = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow("cancelada") : undefined));
    await expect(saveMinutesDraftService(cancelled.db, U, { meetingId: "m1", summary: "x", agreements: [] })).rejects.toThrow(/cancelada/);
    await expect(saveMinutesDraftService(cancelled.db, U, { meetingId: "m1", summary: "a".repeat(4001), agreements: [] })).rejects.toThrow(/supera/);
  });

  it("aprobar sin confirmacion explicita o sin minuta falla; con minuta marca realizada", async () => {
    const none = createFakeDb(() => undefined);
    await expect(approveMinutesService(none.db, U, "m1", false)).rejects.toThrow(/explícita/);
    expect(none.calls).toHaveLength(0);

    const noMinutes = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow() : undefined));
    await expect(approveMinutesService(noMinutes.db, U, "m1", true)).rejects.toThrow(/No hay minuta/);

    const empty = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow() : c.table === "parent_meeting_minutes" ? { data: { summary: "", agreements: [], approved_at: null }, error: null } : undefined));
    await expect(approveMinutesService(empty.db, U, "m1", true)).rejects.toThrow(/vacía/);

    const ok = createFakeDb((c) =>
      c.table === "parent_meetings" && c.op === "select" ? meetingRow() : c.table === "parent_meeting_minutes" && c.op === "select" ? { data: { summary: "Resumen", agreements: [{ text: "A" }], approved_at: null }, error: null } : undefined,
    );
    const res = await approveMinutesService(ok.db, U, "m1", true);
    expect(res.agreements).toEqual([{ text: "A" }]);
    const meetingUpdate = ok.calls.find((c) => c.table === "parent_meetings" && c.op === "update")!;
    expect(meetingUpdate.payload).toMatchObject({ status: "realizada" });
    const minutesUpdate = ok.calls.find((c) => c.table === "parent_meeting_minutes" && c.op === "update")!;
    expect(minutesUpdate.filters).toContainEqual(["approved_at", null]);
  });

  it("cancelar solo una reunion convocada", async () => {
    const done = createFakeDb((c) => (c.table === "parent_meetings" ? meetingRow("realizada") : undefined));
    await expect(cancelMeetingService(done.db, U, "m1")).rejects.toThrow(/no puede cancelarse/);
  });
});
