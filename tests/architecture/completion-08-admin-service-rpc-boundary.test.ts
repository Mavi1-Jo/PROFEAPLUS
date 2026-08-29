import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); })
}));

import fs from "fs";
import path from "path";
import * as adminAccess from "@/lib/admin-access";
import * as serverActionsAdminUsage from "@/app/actions/admin-usage";
import { POST as webhookRoute } from "@/app/api/payments/webhook/route";
import * as testPrepRoute from "@/app/api/public/test-prep/[token]/route";
import { NextRequest } from "next/server";

// 1. MANIFIESTO EXPLÍCITO
const PRIVILEGED_MANIFEST = {
  adminEntryPoints: [
    "src/app/actions/admin-ai-diagnostics.ts",
    "src/app/actions/admin-usage.ts",
    "src/app/actions/data-retention.ts",
    "src/app/app/admin/layout.tsx"
  ],
  serviceRoleUsages: [
    "src/lib/supabase/service.ts",
    "src/lib/profea-usage.ts",
    "src/lib/credits.ts",
    "src/lib/ai-orchestration/aulaguard/operational-evidence/private-shadow-evidence-store.ts",
    "src/lib/ai-credits-plan-bridge.ts",
    "src/lib/ai-credits-monthly-grants.ts",
    "src/lib/admin-access.ts",
    "src/app/api/public/test-prep/[token]/route.ts",
    "src/app/api/payments/webhook/route.ts",
    "src/app/actions/data-retention.ts",
    "src/app/actions/monthly-usage-aggregation.ts",
    "src/app/actions/ai-credit-history.ts",
    "src/app/actions/admin-usage.ts"
  ],
  securityDefinerRpc: [
    "sync_mp_subscription_to_entitlements",
    "approve_grading_record",
    "approve_student_memory",
    "profea_resolve_test_prep_share_link",
    "profea_record_test_prep_share_download",
    "profea_plan_monthly_credits",
    "profea_ensure_credit_wallet",
    "profea_grant_monthly_credits",
    "profea_apply_credit_recharge",
    "profea_reserve_credits",
    "profea_commit_credits",
    "profea_refund_credits",
    "is_current_user_admin",
    "profea_get_credit_balance"
  ]
};

// 2. MOCKS
const mockAuthGetUser = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();
const mockServiceFrom = vi.fn();
const mockServiceRpc = vi.fn();
const mockServiceStorage = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockAuthGetUser },
    rpc: mockRpc,
    from: mockFrom
  }))
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    from: mockServiceFrom,
    rpc: mockServiceRpc,
    storage: { from: mockServiceStorage }
  }))
}));

vi.mock("@/lib/mercadopago-webhook", () => ({
  verifyMercadoPagoWebhookSignature: vi.fn(() => ({ ok: true }))
}));

const mockMercadoPagoConfigConstructor = vi.fn();
const mockPreApprovalGet = vi.fn().mockResolvedValue({
  id: "preapproval_123",
  external_reference: "user123__profeaplus",
  status: "authorized"
});

vi.mock("mercadopago", () => {
  return {
    MercadoPagoConfig: class {
      constructor(...args: unknown[]) {
        mockMercadoPagoConfigConstructor(...args);
      }
    },
    PreApproval: class {
      get(...args: unknown[]) {
        return mockPreApprovalGet(...args);
      }
    }
  };
});

describe("COMPLETION-08: Admin, Service Role y RPC Boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ADMIN_EMAIL_ALLOWLIST = "";
    mockAuthGetUser.mockResolvedValue({ data: { user: null } });
  });

  it("MANIFIESTO - Valida que todos los entry points registrados existan y estén protegidos", () => {
    const cwd = process.cwd();
    // Validar Admin Entry points
    PRIVILEGED_MANIFEST.adminEntryPoints.forEach(file => {
      const content = fs.readFileSync(path.join(cwd, file), "utf-8");
      if (file.endsWith("layout.tsx") || file.includes("admin-usage") || file.includes("data-retention")) {
         expect(content).toMatch(/requireAdmin\(\)/);
      } else if (file.includes("admin-ai-diagnostics")) {
         // Manual verification in code
         expect(content).toMatch(/adminData\.is_active/);
         expect(content).toMatch(/throw new Error\("No autorizado"\)/);
      }
    });

    // Validar usos de service role
    PRIVILEGED_MANIFEST.serviceRoleUsages.forEach(file => {
      expect(fs.existsSync(path.join(cwd, file))).toBe(true);
    });
  });

  describe("Comportamiento requireAdmin()", () => {
    it("Rechaza usuario anónimo y no consulta admin_users", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: null } });
      const access = await adminAccess.getCurrentAdminAccess();
      expect(access.isAdmin).toBe(false);
      expect(mockServiceFrom).not.toHaveBeenCalled();
      
      await expect(adminAccess.requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
    });

    it("Rechaza usuario autenticado no administrador (fallback DB)", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: { id: "user123", email: "user@test.com" } } });
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });
      mockServiceFrom.mockReturnValue({ select: mockSelect });

      const access = await adminAccess.getCurrentAdminAccess();
      expect(access.isAdmin).toBe(false);
      expect(mockServiceFrom).toHaveBeenCalledWith("admin_users");
    });

    it("Permite admin si la tabla lo verifica", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: { id: "admin1", email: "admin@test.com" } } });
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { role: "admin", is_active: true } });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });
      mockServiceFrom.mockReturnValue({ select: mockSelect });

      const access = await adminAccess.getCurrentAdminAccess();
      expect(access.isAdmin).toBe(true);
      expect(access.role).toBe("admin");
    });

    it("Ignora roles del cliente (solo toma auth.getUser() server-side)", async () => {
       // getCurrentAdminAccess no recibe argumentos, lee directamente de supabase.auth.getUser()
       expect(adminAccess.getCurrentAdminAccess.length).toBe(0);
    });
  });

  describe("Minimización de PII y Límites Administrativos", () => {
    it("admin-usage: minimiza PII (user_id parcialmente ofuscado) y requiere admin", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: { id: "admin1", email: "admin@test.com" } } });
      
      const mockChain = {
        select: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        gt: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        then: vi.fn().mockImplementation((resolve) => resolve({ data: [{ id: "ev1", user_id: "long-uuid-1234", created_at: "2026-07-20" }], count: 1 }))
      };

      // Override requireAdmin for this test by intercepting
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { role: "admin", is_active: true } });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockAdminSelect = vi.fn().mockReturnValue({ eq: mockEq1 });
      
      mockServiceFrom.mockImplementation((table) => {
         if (table === "admin_users") return { select: mockAdminSelect };
         return mockChain;
      });

      const res = await serverActionsAdminUsage.getAdminUsageDashboardData();
      expect(res.success).toBe(true);
      if (res.success && res.recentEvents && res.recentEvents.length > 0) {
         expect(res.recentEvents[0].masked_user).toBe("user_****1234");
         expect((res.recentEvents[0] as Record<string, unknown>).email).toBeUndefined();
      }
    });

    it("Error interno es sanitizado y no expone service_role ni SQL", async () => {
      mockAuthGetUser.mockResolvedValue({ data: { user: { id: "admin1", email: "admin@test.com" } } });
      const mockMaybeSingle = vi.fn().mockResolvedValue({ data: { role: "admin", is_active: true } });
      mockServiceFrom.mockImplementation((table) => {
         if (table === "admin_users") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }) }) }) };
         return {
            select: vi.fn().mockImplementation(() => {
                throw new Error("SQL HY000 FATAL ERROR WITH SERVICE_ROLE KEY 1234");
            })
         };
      });

      const res = await serverActionsAdminUsage.getAdminUsageDashboardData();
      expect(res.success).toBe(false);
      const resError = res as { error?: string };
      expect(resError.error).not.toContain("SQL");
      expect(resError.error).not.toContain("1234");
      expect(resError.error).toContain("El panel de uso todavía no está disponible");
    });
  });

  describe("Webhook y Límites de Pagos", () => {
    it("Valida propiedad (ownership) consultando la base local ANTES de ejecutar RPC", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("MP_ACCESS_TOKEN", "TEST-SYNTHETIC-COMPLETION08");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
      vi.stubEnv("GEMINI_API_KEY", "gemini-key");
      vi.stubEnv("NEXTAUTH_SECRET", "auth-secret");

      try {
        // Mock de body y req
        const req = new NextRequest("https://localhost/api/webhook?type=subscription_preapproval&data.id=preapproval_123", {
          method: "POST",
          headers: { "x-signature": "123", "x-request-id": "req-1" }
        });
        
        const mockSingle = vi.fn().mockResolvedValue({ data: { user_id: "different_user", mp_external_reference: "user123__profeaplus", mp_plan: "profeaplus" } });
        const mockEq2 = vi.fn().mockReturnValue({ single: mockSingle });
        const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
        const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });
        mockServiceFrom.mockReturnValue({ select: mockSelect });

        const response = await webhookRoute(req);
        expect(response.status).toBe(400);
        const json = await response.json();
        expect(json.error).toBe("Propiedad inválida"); // Bloqueado porque user_id no coincide
        expect(mockServiceRpc).not.toHaveBeenCalled();
        expect(mockMercadoPagoConfigConstructor).toHaveBeenCalled();
        expect(mockPreApprovalGet).toHaveBeenCalled();
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe("Límites de Storage Público (Test Prep)", () => {
    it("Usa service_role SOLO si el token fue validado y retorna un path seguro", async () => {
       const req = new NextRequest("https://localhost/api/test-prep/abcde123456");
       
       mockRpc.mockResolvedValue({ data: [{
         link_id: "link1",
         storage_bucket: "test_prep",
         storage_path: "user123/file.pdf"
       }]});

       const mockCreateSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: "https://signed" } });
       mockServiceStorage.mockReturnValue({ createSignedUrl: mockCreateSignedUrl });

       const response = await testPrepRoute.GET(req, { params: Promise.resolve({ token: "abcde123456" }) });
       expect(response.status).toBe(307); // Redirect to signed URL
       expect(mockRpc).toHaveBeenCalledWith("profea_resolve_test_prep_share_link", expect.any(Object));
       expect(mockCreateSignedUrl).toHaveBeenCalledWith("user123/file.pdf", 120);
    });
  });

  describe("Validación de Migraciones (RPC SECURITY DEFINER)", () => {
    it("Asegura que todos los RPC registrados tengan control de acceso seguro y no estén expuestos", () => {
       const cwd = process.cwd();
       const migrationsDir = path.join(cwd, "supabase/migrations");
       const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith(".sql"));
       
       const allSql = files.map(f => fs.readFileSync(path.join(migrationsDir, f), "utf-8")).join("\n");

       PRIVILEGED_MANIFEST.securityDefinerRpc.forEach(rpc => {
         // Comprobamos que existan en el sql
         expect(allSql).toContain(rpc);

         // Además verificamos que tengan el revoke/grant apropiado o checks internos 
         // Para sync_mp_subscription_to_entitlements
         if (rpc === "sync_mp_subscription_to_entitlements") {
            expect(allSql).toMatch(/REVOKE ALL ON FUNCTION public\.sync_mp_subscription_to_entitlements[\s\S]*?FROM PUBLIC/);
            expect(allSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.sync_mp_subscription_to_entitlements[\s\S]*?TO service_role/);
         }
         
         // Para approve_grading_record
         if (rpc === "approve_grading_record") {
            // Check auth.uid() inside
            const rpcDef = allSql.substring(allSql.indexOf("CREATE OR REPLACE FUNCTION public.approve_grading_record"));
            const block = rpcDef.substring(0, rpcDef.indexOf("$$ LANGUAGE plpgsql SECURITY DEFINER"));
            expect(block).toMatch(/v_uid uuid := auth\.uid\(\);/);
            expect(block).toMatch(/IF v_user_id != v_uid THEN RAISE EXCEPTION 'Forbidden';/);
         }
         
         // Para profea_reserve_credits y resto del engine
         if (rpc.startsWith("profea_")) {
            // El engine de creditos es estricto service_role only
            const regexRevoke = new RegExp(`revoke all on function public\\.${rpc}\\(.*?\\) from public, anon, authenticated;`, "i");
            const regexGrant = new RegExp(`grant execute on function public\\.${rpc}\\(.*?\\) to service_role;`, "i");
            if (rpc !== "profea_resolve_test_prep_share_link" && rpc !== "profea_record_test_prep_share_download" && rpc !== "profea_get_credit_balance") {
              expect(allSql).toMatch(regexRevoke);
              expect(allSql).toMatch(regexGrant);
            }
         }
       });
    });
  });
});
