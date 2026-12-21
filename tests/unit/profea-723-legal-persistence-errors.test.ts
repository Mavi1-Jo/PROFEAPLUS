import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signUp, record } = vi.hoisted(() => ({ signUp: vi.fn(), record: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp } }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/legal/canonical-legal-writer", () => ({
  recordAllCanonicalLegalAcceptances: record,
}));

import { signup } from "@/app/actions/auth";

function form() {
  const f = new FormData();
  f.set("email", "a@b.cl");
  f.set("password", "12345678");
  f.set("confirmPassword", "12345678");
  f.set("preventRedirect", "true");
  f.set("termsAccepted", "true");
  f.set("privacyAccepted", "true");
  f.set("teacherResponsibilityAccepted", "true");
  return f;
}

describe("PROFEA-723 errores seguros de persistencia legal", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "dummy";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...saved };
    vi.restoreAllMocks();
    signUp.mockReset();
    record.mockReset();
  });

  it("falla de escritura canonica: la respuesta no contiene el mensaje interno ni marca exito", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: { access_token: "t" } }, error: null });
    record.mockRejectedValue(new Error('duplicate key value violates constraint "canonical_legal_acceptances_pkey"'));
    const r = await signup(form());
    expect(JSON.stringify(r)).not.toMatch(/constraint|pkey|violates|canonical_legal/i);
    expect(r).not.toHaveProperty("success");
    expect(r).toHaveProperty("canonicalPending", true);
    expect(console.error).toHaveBeenCalledWith("[SIGNUP_CANONICAL_WRITE_FAILED]", expect.any(String));
  });

  it("sin sesion inmediata (confirmacion de correo) no se escribe aceptacion canonica ni se declara exito", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
    const r = await signup(form());
    expect(record).not.toHaveBeenCalled();
    expect(r).toEqual({ info: "confirm_email" });
  });

  it("falta uno de los tres consentimientos: no se llama a signUp ni al escritor", async () => {
    const f = form();
    f.delete("privacyAccepted");
    const r = (await signup(f)) as { error?: string };
    expect(r.error).toBeTruthy();
    expect(signUp).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });
});
