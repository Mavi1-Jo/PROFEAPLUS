import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock @supabase/ssr capturing client configuration for cookie propagation testing
let capturedCookieConfig: {
  getAll?: () => unknown[];
  setAll?: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
} | null = null;

const mockGetUser = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn((_url: string, _key: string, options: { cookies: typeof capturedCookieConfig }) => {
    capturedCookieConfig = options.cookies;
    return {
      auth: {
        getUser: mockGetUser,
      },
    };
  }),
}));

// Real product imports
import { middleware } from "@/middleware";
import { updateSession } from "@/lib/supabase/middleware";

describe("H-19 / H-17: Network-Level /app Authentication Defense & Cookie Propagation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedCookieConfig = null;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";
  });

  describe("Unauthenticated requests (user === null)", () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    });

    it("redirects /app to /login", async () => {
      const req = new NextRequest("http://localhost:3000/app");
      const res = await middleware(req);

      expect(res.status).toBe(307);
      const redirectLocation = res.headers.get("location");
      expect(redirectLocation).toBe("http://localhost:3000/login");
    });

    it("redirects /app/cursos to /login", async () => {
      const req = new NextRequest("http://localhost:3000/app/cursos");
      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/login");
    });

    it("redirects nested routes /app/evaluaciones/nueva to /login", async () => {
      const req = new NextRequest("http://localhost:3000/app/evaluaciones/nueva");
      const res = await middleware(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/login");
    });

    it("allows public route /login without redirect to /login (no login redirect loop)", async () => {
      const req = new NextRequest("http://localhost:3000/login");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows unauthenticated /signup without redirect (public / allowed)", async () => {
      const req = new NextRequest("http://localhost:3000/signup");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows actual auth callback route /auth/callback (public / allowed, no callback redirect loop)", async () => {
      const req = new NextRequest("http://localhost:3000/auth/callback?code=mock-pkce-code");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows actual public test-prep share route /compartir/material/[token] (public / allowed)", async () => {
      const req = new NextRequest("http://localhost:3000/compartir/material/tok_test_share_123");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows actual public test-prep API route /api/public/test-prep/[token] (public / allowed)", async () => {
      const req = new NextRequest("http://localhost:3000/api/public/test-prep/tok_test_share_123");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows public route /terminos", async () => {
      const req = new NextRequest("http://localhost:3000/terminos");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows public route /privacidad", async () => {
      const req = new NextRequest("http://localhost:3000/privacidad");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows public root /", async () => {
      const req = new NextRequest("http://localhost:3000/");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });
  });

  describe("Authenticated requests (user !== null)", () => {
    const mockUser = {
      id: "00000000-0000-0000-0000-000000000001",
      email: "teacher@example.com",
    };

    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: mockUser }, error: null });
    });

    it("allows authenticated user to access /app", async () => {
      const req = new NextRequest("http://localhost:3000/app");
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("allows authenticated user to access /app/cursos", async () => {
      const req = new NextRequest("http://localhost:3000/app/cursos");
      const res = await updateSession(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });

    it("redirects authenticated user from /login to /app", async () => {
      const req = new NextRequest("http://localhost:3000/login");
      const res = await middleware(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/app");
    });

    it("redirects authenticated user from /signup to /app", async () => {
      const req = new NextRequest("http://localhost:3000/signup");
      const res = await middleware(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/app");
    });

    it("allows authenticated user to access /auth/callback without redirect loop to /app", async () => {
      const req = new NextRequest("http://localhost:3000/auth/callback?code=mock-exchange-code");
      const res = await middleware(req);

      // Must allow the route handler to process exchangeCodeForSession without redirect loop
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
    });
  });

  describe("Supabase cookie propagation across redirects (H-19)", () => {
    it("preserves refreshed cookies when redirecting unauthenticated user from /app to /login", async () => {
      mockGetUser.mockImplementation(async () => {
        // Simulate Supabase SSR setAll invocation during session verification/refresh
        capturedCookieConfig?.setAll?.([
          {
            name: "sb-access-token",
            value: "refreshed-unauth-access-token",
            options: { path: "/", httpOnly: true, secure: true },
          },
          {
            name: "sb-refresh-token",
            value: "refreshed-unauth-refresh-token",
            options: { path: "/", httpOnly: true, secure: true },
          },
        ]);
        return { data: { user: null }, error: null };
      });

      const req = new NextRequest("http://localhost:3000/app");
      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/login");

      // Verify cookies are propagated onto the redirect response
      const accessToken = res.cookies.get("sb-access-token");
      const refreshToken = res.cookies.get("sb-refresh-token");
      expect(accessToken).toBeDefined();
      expect(accessToken?.value).toBe("refreshed-unauth-access-token");
      expect(refreshToken).toBeDefined();
      expect(refreshToken?.value).toBe("refreshed-unauth-refresh-token");

      const setCookieHeader = res.headers.get("set-cookie");
      expect(setCookieHeader).toContain("sb-access-token=refreshed-unauth-access-token");
      expect(setCookieHeader).toContain("sb-refresh-token=refreshed-unauth-refresh-token");
    });

    it("preserves refreshed cookies when redirecting authenticated user from /login to /app", async () => {
      const mockUser = {
        id: "00000000-0000-0000-0000-000000000001",
        email: "teacher@example.com",
      };

      mockGetUser.mockImplementation(async () => {
        // Simulate Supabase SSR token refresh during auth check
        capturedCookieConfig?.setAll?.([
          {
            name: "sb-access-token",
            value: "refreshed-auth-access-token",
            options: { path: "/", httpOnly: true, secure: true },
          },
        ]);
        return { data: { user: mockUser }, error: null };
      });

      const req = new NextRequest("http://localhost:3000/login");
      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/app");

      const accessToken = res.cookies.get("sb-access-token");
      expect(accessToken).toBeDefined();
      expect(accessToken?.value).toBe("refreshed-auth-access-token");

      const setCookieHeader = res.headers.get("set-cookie");
      expect(setCookieHeader).toContain("sb-access-token=refreshed-auth-access-token");
    });
  });
});
