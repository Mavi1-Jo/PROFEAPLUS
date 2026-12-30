import { describe, it, expect, vi } from "vitest";

// PROFEA-681: un registro ajeno o inexistente es "no encontrado", no un error del sistema.
// supabase-js devuelve el error como objeto simple, no como instancia de Error.
const noRows = { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const query = { select: () => query, eq: () => query, single: async () => ({ data: null, error: noRows }) };
    return { auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) }, from: () => query };
  },
}));

import { getRubric } from "@/app/actions/rubrics";

describe("PROFEA-681: rúbrica de otro docente", () => {
  it("se informa como no encontrada", async () => {
    await expect(getRubric("11111111-1111-4111-8111-111111111111")).resolves.toEqual({
      success: false,
      error: "Rúbrica no encontrada",
      notFound: true,
    });
  });
});
