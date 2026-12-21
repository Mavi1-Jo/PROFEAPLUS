import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, redirect } = vi.hoisted(() => ({ getUser: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));
vi.mock("next/navigation", () => ({ redirect }));

import HomePage from "@/app/page";

describe("PROFEA-725 raiz '/' segun sesion", () => {
  beforeEach(() => {
    getUser.mockReset();
    redirect.mockReset();
  });

  it("sin sesion entra a la demo publica", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    await HomePage();
    expect(redirect).toHaveBeenCalledWith("/app/demo-piloto");
  });

  it("con sesion va al panel /app", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    await HomePage();
    expect(redirect).toHaveBeenCalledWith("/app");
  });
});
