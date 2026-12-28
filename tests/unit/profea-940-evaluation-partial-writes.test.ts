import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeDb } from "../helpers/fake-supabase";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { updateSubmission, publishGradebookEntry } from "@/app/actions/gradebook";
import { createEvaluationWithRoster } from "@/app/actions/evaluations";

// PROFEA-940 (EVAL-03): si la segunda escritura falla, la acción no puede informar éxito.
type Handler = Parameters<typeof createFakeDb>[0];
function use(handler: Handler) {
  const fake = createFakeDb(handler);
  const db = fake.db as unknown as Record<string, unknown>;
  db.auth = { getUser: async () => ({ data: { user: { id: "u1" } } }) };
  vi.mocked(createClient).mockResolvedValue(db as never);
  return fake;
}
const fail = { data: null, error: { message: "fallo inducido" } };

describe("PROFEA-940 escrituras parciales de evaluación", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cambiar el estado de una entrega informa el fallo de la segunda escritura", async () => {
    use((c) => (c.table === "evaluation_students" && c.op === "update" ? fail : undefined));
    await expect(
      updateSubmission({ submissionId: "s1", evaluationStudentId: "es1", evaluationId: "e1", submissionStatus: "submitted" }),
    ).rejects.toThrow(/entrega/i);
  });

  it("publicar una nota informa el fallo de la segunda escritura", async () => {
    use((c) => {
      if (c.table === "gradebook_entries" && c.op === "select") return { data: { id: "g1", evaluation_student_id: "es1" }, error: null };
      return c.table === "evaluation_students" && c.op === "update" ? fail : undefined;
    });
    await expect(publishGradebookEntry("g1", "e1")).rejects.toThrow(/publicar/i);
  });

  it("si falla la nómina no queda la evaluación creada a medias", async () => {
    const deleted: string[] = [];
    const fake = use((c) => {
      if (c.table === "courses") return { data: { id: "c1" }, error: null };
      if (c.table === "evaluations" && c.op === "insert") return { data: { id: "e1" }, error: null };
      if (c.table === "students") return { data: [{ id: "st1" }], error: null };
      return c.table === "evaluation_students" ? fail : undefined;
    });
    const db = fake.db as unknown as { from: (t: string) => Record<string, unknown> };
    const from = db.from.bind(db);
    db.from = (table: string) => {
      const chain = from(table);
      chain.delete = () => {
        deleted.push(table);
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      };
      return chain;
    };
    await expect(createEvaluationWithRoster({ title: "Prueba", courseId: "c1" })).rejects.toThrow(/no se creó/i);
    expect(deleted).toEqual(["evaluations"]);
  });
});
