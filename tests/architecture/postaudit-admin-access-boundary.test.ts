import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

// Mock @/lib/supabase/server
const mockGetUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

// Mock @/lib/supabase/service
const mockAdminSelect = vi.fn();
const mockAdminEq = vi.fn();
const mockAdminMaybeSingle = vi.fn();

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === "admin_users") {
        return {
          select: mockAdminSelect,
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
  })),
}));

import { getCurrentAdminAccess, isCurrentUserAdmin, requireAdmin } from "@/lib/admin-access";

describe("Admin Access Guard Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ADMIN_EMAIL_ALLOWLIST;

    mockAdminSelect.mockReturnValue({
      eq: mockAdminEq,
    });
    mockAdminEq.mockReturnValue({
      eq: vi.fn(() => ({
        maybeSingle: mockAdminMaybeSingle,
      })),
    });
  });

  it("CASE 1: Grants admin access to canonical superadmin in database", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-123", email: "former-admin@example.test" },
      },
    });

    mockAdminMaybeSingle.mockResolvedValue({
      data: { role: "superadmin", is_active: true },
      error: null,
    });

    const access = await getCurrentAdminAccess();
    expect(access.isAdmin).toBe(true);
    expect(access.role).toBe("superadmin");
    expect(access.source).toBe("database");
    expect(access.email).toBe("former-admin@example.test");

    const isCurrent = await isCurrentUserAdmin();
    expect(isCurrent).toBe(true);

    const required = await requireAdmin();
    expect(required.isAdmin).toBe(true);
  });

  it("CASE 2: Queries admin_users by email only without referencing nonexistent user_id column", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-456", email: "admin@colegio.edu" },
      },
    });

    mockAdminMaybeSingle.mockResolvedValue({
      data: { role: "admin", is_active: true },
      error: null,
    });

    await getCurrentAdminAccess();

    // Verify select was called with exact valid columns
    expect(mockAdminSelect).toHaveBeenCalledWith("role, is_active");
    // Verify first filter is eq('email', 'admin@colegio.edu')
    expect(mockAdminEq).toHaveBeenCalledWith("email", "admin@colegio.edu");
  });

  it("CASE 3: Blocks authenticated user without admin_users record and not in allowlist", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-789", email: "docente@colegio.edu" },
      },
    });

    mockAdminMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const access = await getCurrentAdminAccess();
    expect(access.isAdmin).toBe(false);
    expect(access.role).toBeNull();
    expect(access.source).toBeNull();

    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("CASE 4: Blocks inactive admin (is_active = false in DB)", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-inactive", email: "inactive.admin@example.com" },
      },
    });

    // When is_active=true filter does not match
    mockAdminMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const access = await getCurrentAdminAccess();
    expect(access.isAdmin).toBe(false);
    expect(access.role).toBeNull();

    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("CASE 5: Allows emergency fallback when in ADMIN_EMAIL_ALLOWLIST", async () => {
    process.env.ADMIN_EMAIL_ALLOWLIST = "emergency@profea.cl, other@profea.cl";

    mockGetUser.mockResolvedValue({
      data: {
        user: { id: "user-env", email: "emergency@profea.cl" },
      },
    });

    mockAdminMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const access = await getCurrentAdminAccess();
    expect(access.isAdmin).toBe(true);
    expect(access.role).toBe("admin");
    expect(access.source).toBe("env");
  });
});
