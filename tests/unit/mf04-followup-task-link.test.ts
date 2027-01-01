import { describe, it, expect, vi } from "vitest";
import { FLOW_TEMPLATE_REGISTRY as FLOW_TEMPLATES } from "@/lib/automation/registries/flow-template-registry";
import { resolveStepInputs } from "@/lib/automation/engine/step-input-resolver";
import { validateActionInputPayload } from "@/lib/automation/registries/action-registry";
import { asOptionalUuid, executeTaskActionCommit } from "@/lib/automation/adapters/task-adapter";

const COURSE = "28a77c00-d815-4e47-8cdb-035c9520a594";
const STUDENT = "c06e41eb-55be-461b-a7bb-f74891cf9deb";

function mf04Step2() {
  const t = Object.values(FLOW_TEMPLATES as Record<string, { source_flow_id?: string; action_steps: { step_id: string; input_mapping?: Record<string, unknown> }[] }>)
    .find((x) => x.source_flow_id === "MF04");
  const step = t?.action_steps.find((s) => s.step_id === "MF04-S2");
  if (!step) throw new Error("MF04-S2 no encontrado");
  return step;
}

describe("MF04: el pendiente de seguimiento queda vinculado al curso y al estudiante", () => {
  it("resuelve curso y estudiante desde el evento de tarea vencida", () => {
    const { inputs, unresolved } = resolveStepInputs(mf04Step2().input_mapping, {
      reference_ids: { task_id: "t1", student_id: STUDENT, course_id: COURSE },
    });
    expect(unresolved).toEqual([]);
    expect(inputs.course_id).toBe(COURSE);
    expect(inputs.student_id).toBe(STUDENT);
    expect(validateActionInputPayload("task.create_teacher_task", inputs).valid).toBe(true);
  });

  it("ignora un 'auto:' sin resolver en vez de guardarlo como identificador", () => {
    expect(asOptionalUuid("auto:course")).toBeNull();
    expect(asOptionalUuid(undefined)).toBeNull();
    expect(asOptionalUuid(COURSE)).toBe(COURSE);
  });

  it("el adaptador guarda course_id y student_id reales y descarta los no resueltos", async () => {
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "new-task" }, error: null }) }) });
    const supabase = {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
        insert,
      }),
    } as never;
    const principal = { teacher_id: "e3546a6e-a2e5-4fe0-9cb7-05439b305842" } as never;

    const ok = await executeTaskActionCommit(supabase, principal, { task_text: "Seguimiento", course_id: COURSE, student_id: STUDENT }, "S2:e1");
    expect(ok.ok).toBe(true);
    expect(insert.mock.calls[0][0]).toMatchObject({ course_id: COURSE, student_id: STUDENT });

    await executeTaskActionCommit(supabase, principal, { task_text: "Seguimiento", course_id: "auto:course", student_id: "auto:student" }, "S2:e2");
    expect(insert.mock.calls[1][0]).toMatchObject({ course_id: null, student_id: null });
  });
});
