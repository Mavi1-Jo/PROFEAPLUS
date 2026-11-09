import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetUserById = vi.fn();
const mockAdminSelect = vi.fn();
const mockProfilesSelect = vi.fn();

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    auth: {
      admin: {
        getUserById: mockGetUserById,
      },
    },
    from: vi.fn((table: string) => {
      if (table === "admin_users") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: mockAdminSelect,
              })),
            })),
          })),
        };
      }
      if (table === "profiles") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: mockProfilesSelect,
            })),
          })),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
  })),
}));

import { resolveUserCreditPlan } from "@/lib/ai-credits-plan-bridge";

describe("Admin Authority & Plan Bridge Test Matrix (Gate B.1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ADMIN_EMAIL_ALLOWLIST;
  });

  it("1. Ordinary user: not in admin_users, not in allowlist -> isAdmin=false, planType matches profile", async () => {
    mockGetUserById.mockResolvedValue({
      data: { user: { id: "user-1", email: "teacher@school.cl" } },
    });
    mockAdminSelect.mockResolvedValue({ data: null, error: null });
    mockProfilesSelect.mockResolvedValue({ data: { plan: "free" }, error: null });

    const result = await resolveUserCreditPlan("user-1");
    expect(result.isAdmin).toBe(false);
    expect(result.planType).toBe("free");
    expect(result.source).toBe("profile");
    expect(result.isPaid).toBe(false);
  });

  it("2. DB admin: valid active admin_users membership -> isAdmin=true, planType=admin, source=admin_db", async () => {
    mockGetUserById.mockResolvedValue({
      data: { user: { id: "user-admin-db", email: "admin-db@profea.cl" } },
    });
    mockAdminSelect.mockResolvedValue({
      data: { role: "admin", is_active: true },
      error: null,
    });

    const result = await resolveUserCreditPlan("user-admin-db");
    expect(result.isAdmin).toBe(true);
    expect(result.planType).toBe("admin");
    expect(result.source).toBe("admin_db");
    expect(result.isPaid).toBe(true);
  });

  it("3. Allowlisted admin: in ADMIN_EMAIL_ALLOWLIST -> isAdmin=true, planType=admin, source=admin_env", async () => {
    process.env.ADMIN_EMAIL_ALLOWLIST = "bootstrap@profea.cl,emergency@profea.cl";
    mockGetUserById.mockResolvedValue({
      data: { user: { id: "user-env", email: "bootstrap@profea.cl" } },
    });
    mockAdminSelect.mockResolvedValue({ data: null, error: null });

    const result = await resolveUserCreditPlan("user-env");
    expect(result.isAdmin).toBe(true);
    expect(result.planType).toBe("admin");
    expect(result.source).toBe("admin_env");
    expect(result.isPaid).toBe(true);
  });

  it("4. Former hardcoded personal email without DB/env record: -> NO automatic privilege, resolves to profile", async () => {
    // Synthetic representation as strictly instructed in Section 10
    mockGetUserById.mockResolvedValue({
      data: { user: { id: "user-former", email: "former-hardcode-synthetic@example.com" } },
    });
    mockAdminSelect.mockResolvedValue({ data: null, error: null });
    mockProfilesSelect.mockResolvedValue({ data: { plan: "free" }, error: null });

    const result = await resolveUserCreditPlan("user-former");
    expect(result.isAdmin).toBe(false);
    expect(result.planType).toBe("free");
    expect(result.source).toBe("profile");
    expect(result.isPaid).toBe(false);
  });
});
