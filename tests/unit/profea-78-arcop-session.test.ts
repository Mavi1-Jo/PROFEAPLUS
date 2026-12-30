import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

// PROFEA-78: con sesión iniciada, el formulario de derechos ARCOP no redirige al inicio.
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) } })),
}));

import { updateSession } from "@/lib/supabase/middleware";

describe("PROFEA-78 portal ARCOP con sesión", () => {
  it("deja abrir las páginas de privacidad y sigue redirigiendo el login", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";
    for (const path of ["/privacidad", "/privacidad/solicitud-arcop"]) {
      const res = await updateSession(new NextRequest(`http://localhost:3000${path}`));
      expect(res.status, path).toBe(200);
    }
    const login = await updateSession(new NextRequest("http://localhost:3000/login"));
    expect(login.headers.get("location")).toBe("http://localhost:3000/app");
  });
});
