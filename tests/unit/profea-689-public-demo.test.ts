import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// PROFEA-689 / PROFEA-690: public exploration. Only the fictional demo is reachable without a session;
// every other /app route keeps the H-19 network-level denial.
const mockGetUser = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser: mockGetUser } })),
}));

import { updateSession } from "@/lib/supabase/middleware";

const req = (path: string) => new NextRequest(`http://localhost:3000${path}`);
const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("PROFEA-689 public exploration vs private route protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  it("lets an anonymous visitor open /app/demo-piloto without a login redirect", async () => {
    for (const path of ["/app/demo-piloto", "/app/demo-piloto/"]) {
      const res = await updateSession(req(path));
      expect(res.status, path).toBe(200);
      expect(res.headers.get("location"), path).toBeNull();
    }
  });

  it("keeps every other /app route private (H-19), including sub-paths and lookalikes of the demo", async () => {
    for (const path of [
      "/app",
      "/app/cursos",
      "/app/evaluaciones/nueva",
      "/app/demo-piloto/otro",
      "/app/demo-piloto-privado",
      "/app/demo",
    ]) {
      const res = await updateSession(req(path));
      expect(res.status, path).toBe(307);
      expect(res.headers.get("location"), path).toBe("http://localhost:3000/login");
    }
  });

  it("does not redirect an authenticated user away from the demo", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const res = await updateSession(req("/app/demo-piloto"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("the demo page uses only static fictional data: no Supabase, no AI gateway, no server actions", () => {
    const src = read("src/app/app/demo-piloto/page.tsx");
    expect(src).toContain("@/lib/demo/profea-demo-data");
    expect(src).not.toMatch(/supabase/i);
    expect(src).not.toMatch(/provider-gateway|runAiGateway|run-ai-operation/);
    expect(src).not.toMatch(/["']use server["']|@\/app\/actions/);
  });

  it("the public information page and the auth dialog both link to the demo route", () => {
    expect(read("src/app/conoce-profea/page.tsx")).toContain('href="/app/demo-piloto"');
    expect(read("src/components/auth/auth-required-dialog.tsx")).toContain('href="/app/demo-piloto"');
  });

  it("every server action that invokes the AI gateway also authenticates the caller (no AI without a session)", () => {
    const dir = join(process.cwd(), "src/app/actions");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    const aiCallers = files.filter((f) =>
      /runAiGateway|runAiOperation|runGovernedAiOperation|run-ai-operation/.test(readFileSync(join(dir, f), "utf8"))
    );
    expect(aiCallers.length).toBeGreaterThan(10);
    for (const f of aiCallers) {
      const src = readFileSync(join(dir, f), "utf8");
      expect(src, f).toMatch(/auth\.getUser|requireUser|getAuthenticatedUser|requireAuth/);
    }
  });
});
