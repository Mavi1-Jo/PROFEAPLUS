import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.7" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { submitArcopRequest } from "@/app/actions/arcop";

// PROFEA-942 (SEC-04): la solicitud enviada con sesión queda vinculada a esa cuenta, y solo a esa.
const input = {
  requesterEmail: "persona@example.test",
  requesterName: "Persona Ficticia",
  requesterType: "DOCENTE" as const,
  rightExercised: "ACCESO" as const,
  details: "Solicito acceso a mis datos personales ficticios.",
};
const update = vi.fn();
function use(userId: string | null, updateError: unknown = null) {
  update.mockReset();
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
  } as never);
  vi.mocked(createServiceClient).mockReturnValue({
    rpc: async () => ({ data: [{ request_id: "r1", received_at: "2026-12-28", deadline_at: "2027-01-27" }], error: null }),
    from: (table: string) => ({
      update: (values: unknown) => ({
        eq: async (column: string, value: string) => {
          update(table, values, column, value);
          return { error: updateError };
        },
      }),
    }),
  } as never);
}

describe("PROFEA-942 vínculo de la solicitud con la cuenta", () => {
  beforeEach(() => vi.stubEnv("ARCOP_HMAC_SECRET", "secreto-de-prueba"));

  it("vincula la solicitud recién creada al usuario de la sesión", async () => {
    use("u1");
    expect((await submitArcopRequest(input)).success).toBe(true);
    expect(update).toHaveBeenCalledWith("data_subject_requests", { user_id: "u1" }, "id", "r1");
  });

  it("sin sesión no vincula a nadie", async () => {
    use(null);
    expect((await submitArcopRequest(input)).success).toBe(true);
    expect(update).not.toHaveBeenCalled();
  });

  it("si falla el vínculo, la solicitud sigue registrada", async () => {
    use("u1", { message: "fallo inducido" });
    expect((await submitArcopRequest(input)).success).toBe(true);
  });
});
