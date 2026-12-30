import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signIn = vi.fn();
const signUp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword: signIn, signUp } }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/legal/canonical-legal-writer", () => ({
  recordAllCanonicalLegalAcceptances: vi.fn(),
}));

import { login, signup } from "@/app/actions/auth";

const LEAKS = /Vercel|Supabase|variables|Logs|AUTH_ERROR|ref:|env/i;

function loginForm() {
  const f = new FormData();
  f.set("email", "a@b.cl");
  f.set("password", "12345678");
  return f;
}
function signupForm() {
  const f = loginForm();
  f.set("confirmPassword", "12345678");
  f.set("termsAccepted", "true");
  f.set("privacyAccepted", "true");
  f.set("teacherResponsibilityAccepted", "true");
  return f;
}

describe("PROFEA-722 errores de autenticacion publicos saneados", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "dummy";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...saved };
    vi.restoreAllMocks();
    signIn.mockReset();
    signUp.mockReset();
  });

  it("login sin configuracion de Supabase devuelve mensaje generico y deja diagnostico en el log", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const r = (await login(loginForm())) as { error?: string };
    expect(r.error).toBeTruthy();
    expect(r.error).not.toMatch(LEAKS);
    expect(console.error).toHaveBeenCalledWith(
      "[AUTH_CONFIG_ERROR] Missing Supabase env vars",
      expect.objectContaining({ hasUrl: false }),
    );
  });

  it("signup sin configuracion devuelve mensaje generico", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const r = (await signup(signupForm())) as { error?: string };
    expect(r.error).not.toMatch(LEAKS);
  });

  it.each([
    ["Invalid API key", undefined],
    ["project not found", undefined],
    ["Signup disabled", undefined],
    ["something unexpected", "weird_code"],
  ])("error del proveedor '%s' no expone detalles internos", async (message, code) => {
    signIn.mockResolvedValue({ error: { message, code, status: 500 } });
    const r = (await login(loginForm())) as { error?: string };
    expect(r.error).toBeTruthy();
    expect(r.error).not.toMatch(LEAKS);
    expect(console.error).toHaveBeenCalledWith(
      "[AUTH_LOGIN_ERROR]",
      expect.objectContaining({ message }),
    );
  });

  it("los errores accionables del usuario se conservan", async () => {
    signIn.mockResolvedValue({ error: { message: "Invalid login credentials", code: "invalid_credentials" } });
    const r = (await login(loginForm())) as { error?: string };
    expect(r.error).toMatch(/Correo o contraseña incorrectos/);
  });
});
