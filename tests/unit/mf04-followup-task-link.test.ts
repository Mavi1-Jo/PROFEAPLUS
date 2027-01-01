import { describe, it, expect, vi } from "vitest";
import { asOptionalUuid, executeTaskActionCommit } from "@/lib/automation/adapters/task-adapter";

const COURSE = "28a77c00-d815-4e47-8cdb-035c9520a594";
const STUDENT = "c06e41eb-55be-461b-a7bb-f74891cf9deb";

describe("MF04: el pendiente de seguimiento queda vinculado al curso y al estudiante", () => {
  it("ignora un 'auto:' sin resolver en vez de guardarlo como identificador", () => {
    expect(asOptionalUuid("auto:course")).toBeNull();
    expect(asOptionalUuid(undefined)).toBeNull();
    expect(asOptionalUuid(COURSE)).toBe(COURSE);
  });

  it("el adaptador guarda course_id y student_id del evento y descarta los inválidos", async () => {
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "new-task" }, error: null }) }) });
    const supabase = {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
        insert,
      }),
    } as never;
    const principal = { teacher_id: "e3546a6e-a2e5-4fe0-9cb7-05439b305842" } as never;

    const ok = await executeTaskActionCommit(supabase, principal, { task_text: "Seguimiento" }, "S2:e1", { course_id: COURSE, student_id: STUDENT });
    expect(ok.ok).toBe(true);
    expect(insert.mock.calls[0][0]).toMatchObject({ course_id: COURSE, student_id: STUDENT });

    await executeTaskActionCommit(supabase, principal, { task_text: "Seguimiento" }, "S2:e2", { course_id: "auto:course", student_id: undefined });
    expect(insert.mock.calls[1][0]).toMatchObject({ course_id: null, student_id: null });
  });
});
