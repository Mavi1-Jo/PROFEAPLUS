/**
 * MF04 (piloto del motor): piezas puras del seguimiento de entregas.
 * La prueba de punta a punta con base de datos real está en
 * tests/integration/real-db/automation-mf04-cycle-real-db.test.ts.
 */
import { describe, it, expect } from "vitest";
import { resolveStepInputs } from "@/lib/automation/engine/step-input-resolver";
import { resolveDueDate } from "@/lib/automation/adapters/task-adapter";
import { buildReminderDraftText, executeReminderDraftCommit } from "@/lib/automation/adapters/reminder-draft-adapter";
import { daysBetween, todayInChile } from "@/lib/automation/engine/overdue-task-emitter";

const TASK_ID = "11111111-1111-4111-8111-111111111111";

describe("resolveStepInputs: los datos del evento reemplazan los 'auto:'", () => {
  it("auto:task_overdue toma el id de la tarea del evento", () => {
    const { inputs, unresolved } = resolveStepInputs({ task_id: "auto:task_overdue" }, { reference_ids: { task_id: TASK_ID } });
    expect(inputs).toEqual({ task_id: TASK_ID });
    expect(unresolved).toEqual([]);
  });

  it("deja el valor y lo informa cuando el evento no trae el dato", () => {
    const { inputs, unresolved } = resolveStepInputs({ task_id: "auto:task_overdue" }, { reference_ids: {} });
    expect(inputs.task_id).toBe("auto:task_overdue");
    expect(unresolved).toEqual(["auto:task_overdue"]);
  });

  it("no toca textos normales ni plazos", () => {
    const { inputs } = resolveStepInputs({ task_text: "Seguimiento", due_date: "3 days" }, { reference_ids: { task_id: TASK_ID } });
    expect(inputs).toEqual({ task_text: "Seguimiento", due_date: "3 days" });
  });

  it("resuelve también dentro de listas", () => {
    const { inputs } = resolveStepInputs({ student_ids: ["auto:student"] }, { reference_ids: { student_id: "s1" } });
    expect(inputs.student_ids).toEqual(["s1"]);
  });
});

describe("resolveDueDate: plazos relativos de las plantillas", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  it("'3 days' pasa a la fecha de dentro de 3 días", () => {
    expect(resolveDueDate("3 days", now)).toBe("2026-03-13");
    expect(resolveDueDate("1 day", now)).toBe("2026-03-11");
  });
  it("una fecha ISO se respeta como AAAA-MM-DD", () => {
    expect(resolveDueDate("2026-04-02T00:00:00Z", now)).toBe("2026-04-02");
  });
  it("sin plazo o con texto inválido no rompe: queda sin plazo", () => {
    expect(resolveDueDate(undefined, now)).toBeNull();
    expect(resolveDueDate("pronto", now)).toBeNull();
  });
});

describe("recordatorio automático: texto fijo, sin IA", () => {
  it("nombra la tarea y al estudiante, y no promete envío", () => {
    const text = buildReminderDraftText({ title: "Entregar guía 3", studentFirstName: "Bruno", courseName: "4° Básico" });
    expect(text).toContain("Recordatorio: Entregar guía 3");
    expect(text).toContain("Bruno");
    expect(text).toContain("4° Básico");
    expect(text.toLowerCase()).not.toContain("enviado");
  });

  it("sin una tarea válida en el evento falla sin tocar la base", async () => {
    const supabase = { from: () => { throw new Error("no debe consultar"); } } as never;
    const principal = { teacher_id: "t1" } as never;
    const res = await executeReminderDraftCommit(supabase, principal, { task_id: "auto:task_overdue" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("REMINDER_TASK_UNRESOLVED");
  });
});

describe("fechas del emisor (Chile)", () => {
  it("la fecha de hoy se toma en horario de Chile, no en UTC", () => {
    // 01:30 UTC del 11-03 sigue siendo 10-03 en Chile (verano: UTC-3).
    expect(todayInChile(new Date("2026-03-11T01:30:00Z"))).toBe("2026-03-10");
    expect(todayInChile(new Date("2026-03-11T12:00:00Z"))).toBe("2026-03-11");
  });
  it("cuenta los días de atraso", () => {
    expect(daysBetween("2026-03-07", "2026-03-10")).toBe(3);
  });
});
