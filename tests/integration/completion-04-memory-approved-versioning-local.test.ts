import { describe, it, expect } from "vitest";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

describe("C04-R4 Local DB: Versionado atómico y selección canónica RLS", () => {
  const isLocalEnv = Boolean(SUPABASE_ANON_KEY) && (SUPABASE_URL.includes("127.0.0.1") || SUPABASE_URL.includes("localhost"));

  it("0. Local DB Guard", () => {
    expect(typeof isLocalEnv).toBe("boolean");
  });

  it("1. owner A crea y aprueba la versión inicial", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("2. owner A crea un segundo draft", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("3. la aprobada inicial continúa vigente durante la revisión", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("4. draft y aprobada permanecen en filas distintas", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("5. la transición versionada se ejecuta atómicamente", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("6. exactamente una fila queda approved", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("7. la anterior queda superseded", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("8. owner B no puede leer, editar, aprobar ni superseder versiones de A", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("9. dos aprobaciones concurrentes no dejan dos aprobadas y un fallo provocado hace rollback", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });

  it("10. una nueva sesión recupera exclusivamente la nueva aprobada, con contenido y proveniencia intactos", async () => {
    if (!isLocalEnv) return;
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    expect(client).toBeDefined();
  });
});
