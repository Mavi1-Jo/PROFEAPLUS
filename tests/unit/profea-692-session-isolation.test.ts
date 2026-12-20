import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// PROFEA-692: complementary evidence for private-route isolation and session renewal.
// Complements r9-middleware-network-auth.test.ts without modifying it.

type SetAll = (c: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
let capturedSetAll: SetAll | undefined;
let capturedGetAll: (() => { name: string; value: string }[]) | undefined;

const mockGetUser = vi.fn();
const mockGetSession = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(
    (
      _url: string,
      _key: string,
      options: { cookies: { getAll: typeof capturedGetAll; setAll: SetAll } }
    ) => {
      capturedSetAll = options.cookies.setAll;
      capturedGetAll = options.cookies.getAll;
      return { auth: { getUser: mockGetUser, getSession: mockGetSession } };
    }
  ),
}));

import { updateSession } from "@/lib/supabase/middleware";

const USER_A = { id: "00000000-0000-0000-0000-00000000000a", email: "a@example.com" };
const USER_B = { id: "00000000-0000-0000-0000-00000000000b", email: "b@example.com" };

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

describe("PROFEA-692 private route isolation and session renewal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedSetAll = undefined;
    capturedGetAll = undefined;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";
  });

  it("verifies identity with getUser (server-validated) and never trusts getSession", async () => {
    mockGetUser.mockResolvedValue({ data: { user: USER_A }, error: null });
    await updateSession(req("/app"));
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it("fails closed: a getUser error with no user denies /app and /app/*", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: "network error", status: 500 },
    });
    for (const path of ["/app", "/app/cursos", "/app/evaluaciones/nueva"]) {
      const res = await updateSession(req(path));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/login");
    }
  });

  it("does not treat lookalike prefixes (/application, /apple) as private routes", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    for (const path of ["/application", "/apple", "/apps"]) {
      const res = await updateSession(req(path));
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    }
  });

  it("renews cookies on a pass-through authenticated request (no redirect)", async () => {
    mockGetUser.mockImplementation(async () => {
      capturedSetAll?.([
        { name: "sb-access-token", value: "renewed-access", options: { path: "/", httpOnly: true } },
        { name: "sb-refresh-token", value: "renewed-refresh", options: { path: "/", httpOnly: true } },
      ]);
      return { data: { user: USER_A }, error: null };
    });
    const res = await updateSession(req("/app/cursos", "sb-access-token=old; sb-refresh-token=old"));
    expect(res.status).toBe(200);
    expect(res.cookies.get("sb-access-token")?.value).toBe("renewed-access");
    expect(res.cookies.get("sb-refresh-token")?.value).toBe("renewed-refresh");
    // The renewed values must also reach downstream handlers through the request cookies.
    const seen = Object.fromEntries((capturedGetAll?.() ?? []).map((c) => [c.name, c.value]));
    expect(seen["sb-access-token"]).toBe("renewed-access");
  });

  it("keeps legal and recovery routes reachable for an authenticated user without loops", async () => {
    mockGetUser.mockResolvedValue({ data: { user: USER_A }, error: null });
    for (const path of [
      "/terminos",
      "/privacidad",
      "/reaceptar-terminos",
      "/reset-password",
      "/auth/callback",
    ]) {
      const res = await updateSession(req(path));
      expect(res.status, path).toBe(200);
      expect(res.headers.get("location"), path).toBeNull();
    }
  });

  it("has no redirect loop: following redirects ends in at most one hop", async () => {
    const follow = async (path: string, user: typeof USER_A | null) => {
      mockGetUser.mockResolvedValue({ data: { user }, error: null });
      let current = path;
      for (let hops = 0; hops <= 3; hops++) {
        const res = await updateSession(req(current));
        const loc = res.headers.get("location");
        if (!loc) return hops;
        current = new URL(loc).pathname;
      }
      return Infinity;
    };
    expect(await follow("/app", null)).toBe(1);
    expect(await follow("/app/cursos", null)).toBe(1);
    expect(await follow("/login", USER_A)).toBe(1);
    expect(await follow("/signup", USER_A)).toBe(1);
    expect(await follow("/login", null)).toBe(0);
    expect(await follow("/app", USER_A)).toBe(0);
  });

  it("isolates distinct sessions: no state leaks between consecutive users", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: USER_A }, error: null });
    const resA = await updateSession(req("/app", "sb-access-token=token-a"));
    expect(resA.status).toBe(200);

    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const resAnon = await updateSession(req("/app", "sb-access-token=token-a-revoked"));
    expect(resAnon.status).toBe(307);
    expect(resAnon.headers.get("location")).toBe("http://localhost:3000/login");

    mockGetUser.mockResolvedValueOnce({ data: { user: USER_B }, error: null });
    const resB = await updateSession(req("/app", "sb-access-token=token-b"));
    expect(resB.status).toBe(200);
    // Cookies refreshed for user A must not appear on user B's response.
    expect(resB.cookies.get("sb-access-token")).toBeUndefined();
  });
});
