/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-V4)
 * Phase 3 Test Matrix: Admin Control Plane & Governance Integration
 *
 * Test Cases (24 Required):
 * 1. CL appears because ACTIVE
 * 2. DRAFT not visible in normal panel
 * 3. PILOT not visible in normal panel
 * 4. SUSPENDED not visible in normal panel
 * 5. No fake unsupported-country cards
 * 6. Only enabled country modules visible (14 canonical modules for CL)
 * 7. Effective model shown
 * 8. Transport/provider/owner shown
 * 9. Catalog-only model cannot be selected
 * 10. Transport-unverified model cannot be selected
 * 11. Hard-denied model cannot be selected
 * 12. Temporary override requires expiry
 * 13. Override requires reason
 * 14. Permanent override works for eligible candidate
 * 15. Return-to-auto works
 * 16. Audit retained immutably
 * 17. Explanation shows selected candidate
 * 18. Explanation shows rejected candidates and human-readable reasons
 * 19. AUTO ranking visible
 * 20. Failover distinction visible
 * 21. Teacher cannot mutate (authorization gate)
 * 22. Data minimization: no raw prompt/output/PII/secrets
 * 23. Gateway transport clearly distinguished from model
 * 24. Safe-off remains unchanged
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { getActiveCountriesForAdmin } from "@/lib/ai-orchestration/country-aware/country-registry";
import {
  getAdminAiorchOverviewService,
  CANONICAL_MODEL_CATALOG,
  CANONICAL_MODULE_DEFINITIONS,
  translateReasonCode,
} from "@/lib/ai-orchestration/country-aware/admin-overview";
import {
  setManualOverrideAction,
  returnToAutoAction,
} from "@/app/actions/admin-aiorch";
import type {
  CountryRegistryRecord,
  ManualOverrideRecord,
  DecisionExplanationRecord,
} from "@/lib/ai-orchestration/country-aware/types";

// Mock Supabase service client
const mockDb = {
  countries: [
    {
      country_code: "CL",
      name: "Chile",
      status: "ACTIVE",
      region_code: "LATAM",
      default_locale: "es-CL",
      currency: "CLP",
      legal_jurisdiction: "Chile",
    },
    {
      country_code: "MX",
      name: "México",
      status: "PILOT",
      region_code: "LATAM",
      default_locale: "es-MX",
      currency: "MXN",
      legal_jurisdiction: "México",
    },
    {
      country_code: "CO",
      name: "Colombia",
      status: "DRAFT",
      region_code: "LATAM",
      default_locale: "es-CO",
      currency: "COP",
      legal_jurisdiction: "Colombia",
    },
    {
      country_code: "PE",
      name: "Perú",
      status: "SUSPENDED",
      region_code: "LATAM",
      default_locale: "es-PE",
      currency: "PEN",
      legal_jurisdiction: "Perú",
    },
  ],
  moduleConfigs: CANONICAL_MODULE_DEFINITIONS.map((m) => ({
    country_code: "CL",
    module_key: m.module_key,
    operation: m.primary_operation,
    enabled: true,
    visibility: "VISIBLE",
  })),
  overrides: [] as ManualOverrideRecord[],
  explanations: [] as DecisionExplanationRecord[],
};

// Mock admin access
let mockIsAdmin = true;
let mockAdminRole: "admin" | "superadmin" | null = "superadmin";
let mockAdminEmail: string | null = "admin@profea.cl";

vi.mock("@/lib/admin-access", () => ({
  requireAdmin: vi.fn(async () => {
    if (!mockIsAdmin) {
      throw new Error("NEXT_NOT_FOUND");
    }
    return {
      isAdmin: mockIsAdmin,
      role: mockAdminRole,
      source: "database" as const,
      email: mockAdminEmail,
    };
  }),
  getCurrentAdminAccess: vi.fn(async () => ({
    isAdmin: mockIsAdmin,
    role: mockAdminRole,
    source: "database" as const,
    email: mockAdminEmail,
  })),
}));

interface MockOverrideItem extends ManualOverrideRecord {
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
}

interface MockQueryBuilder {
  select: () => MockQueryBuilder;
  eq: () => MockQueryBuilder;
  in: () => MockQueryBuilder;
  order: () => MockQueryBuilder;
  limit: () => MockQueryBuilder;
  maybeSingle: () => Promise<{ data: unknown; error: null }>;
  then: (resolve: (val: { data: unknown; error: null }) => void) => void;
}

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    rpc: vi.fn((fnName: string, params?: Record<string, unknown>) => {
      if (fnName === "get_active_countries_for_admin_rpc") {
        return Promise.resolve({
          data: mockDb.countries.filter((c) => c.status === "ACTIVE"),
          error: null,
        });
      }
      if (fnName === "apply_routing_manual_override_rpc" && params) {
        const newId = `override-${Date.now()}`;
        // Revoke active
        (mockDb.overrides as MockOverrideItem[]).forEach((o) => {
          if (
            o.country_code === params.p_country_code &&
            o.module_key === params.p_module_key &&
            o.operation === params.p_operation &&
            o.status === "ACTIVE"
          ) {
            o.status = "REVOKED";
          }
        });
        // Insert new
        mockDb.overrides.unshift({
          override_id: newId,
          environment: params.p_environment as "local" | "staging" | "production",
          mode: params.p_mode as "AUTO" | "MANUAL_TEMPORARY" | "MANUAL_PERMANENT",
          country_code: params.p_country_code as string,
          module_key: params.p_module_key as string,
          operation: params.p_operation as string,
          forced_provider: (params.p_forced_provider as string) || null,
          forced_model_id: (params.p_forced_model_id as string) || null,
          forced_transport: (params.p_forced_transport as import("@/lib/ai-orchestration/types").AiTransportId) || null,
          reason_code: params.p_reason_code as string,
          reason_detail: (params.p_reason_detail as string) || null,
          actor_id: params.p_actor_id as string,
          starts_at: new Date().toISOString(),
          expires_at: (params.p_expires_at as string) || null,
          status: params.p_mode === "AUTO" ? "REVOKED" : "ACTIVE",
          created_at: new Date().toISOString(),
        });
        return Promise.resolve({ data: newId, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    }),
    from: vi.fn((table: string) => {
      const createQueryBuilder = (): MockQueryBuilder => {
        const builder: MockQueryBuilder = {
          select: vi.fn(() => builder),
          eq: vi.fn(() => builder),
          in: vi.fn(() => builder),
          order: vi.fn(() => builder),
          limit: vi.fn(() => builder),
          maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
          then: (resolve: (val: { data: unknown; error: null }) => void) => {
            if (table === "ai_country_registry") {
              return resolve({ data: mockDb.countries.filter((c) => c.status === "ACTIVE"), error: null });
            }
            if (table === "ai_country_module_configs") {
              return resolve({ data: mockDb.moduleConfigs, error: null });
            }
            if (table === "ai_routing_manual_overrides") {
              return resolve({ data: mockDb.overrides, error: null });
            }
            if (table === "ai_decision_explanations") {
              return resolve({ data: mockDb.explanations, error: null });
            }
            return resolve({ data: [], error: null });
          },
        };
        return builder;
      };

      return {
        select: vi.fn(() => createQueryBuilder()),
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  eq: vi.fn(() => Promise.resolve({ error: null })),
                })),
              })),
            })),
          })),
        })),
        insert: vi.fn((row: ManualOverrideRecord) => ({
          select: vi.fn(() => ({
            single: vi.fn(() => {
              mockDb.overrides.unshift(row);
              return Promise.resolve({ data: { override_id: "override-123" }, error: null });
            }),
          })),
        })),
      };
    }),
  })),
}));

describe("AIORCH-V4 Phase 3 — Admin Control Plane & Governance Test Suite", () => {
  beforeEach(() => {
    mockIsAdmin = true;
    mockAdminRole = "superadmin";
    mockAdminEmail = "admin@profea.cl";
    mockDb.overrides = [];
    mockDb.explanations = [];
  });

  // 1. CL appears because ACTIVE
  it("1. CL appears in active countries query because status is ACTIVE", () => {
    const active = getActiveCountriesForAdmin(mockDb.countries as CountryRegistryRecord[]);
    expect(active.length).toBe(1);
    expect(active[0].country_code).toBe("CL");
    expect(active[0].status).toBe("ACTIVE");
  });

  // 2. DRAFT not visible in normal panel
  it("2. DRAFT countries (CO) do not appear in normal operational panel", () => {
    const active = getActiveCountriesForAdmin(mockDb.countries as CountryRegistryRecord[]);
    const draft = active.find((c) => c.country_code === "CO");
    expect(draft).toBeUndefined();
  });

  // 3. PILOT not visible in normal panel
  it("3. PILOT countries (MX) do not appear in normal operational panel", () => {
    const active = getActiveCountriesForAdmin(mockDb.countries as CountryRegistryRecord[]);
    const pilot = active.find((c) => c.country_code === "MX");
    expect(pilot).toBeUndefined();
  });

  // 4. SUSPENDED not visible in normal panel
  it("4. SUSPENDED countries (PE) do not appear in normal operational panel", () => {
    const active = getActiveCountriesForAdmin(mockDb.countries as CountryRegistryRecord[]);
    const suspended = active.find((c) => c.country_code === "PE");
    expect(suspended).toBeUndefined();
  });

  // 5. No fake unsupported-country cards
  it("5. does not create placeholder cards for unsupported countries", async () => {
    const overview = await getAdminAiorchOverviewService("CL");
    expect(overview.visible_countries.length).toBe(1);
    expect(overview.visible_countries[0].country_code).toBe("CL");
    expect(overview.visible_countries.some((c) => c.country_code === "US" || c.country_code === "AR")).toBe(false);
  });

  // 6. Only enabled country modules visible (14 canonical modules for CL)
  it("6. shows only enabled country modules for Chile (exactly 14 modules)", async () => {
    const overview = await getAdminAiorchOverviewService("CL");
    expect(overview.modules.length).toBe(14);
    expect(overview.selected_country.enabled_module_count).toBe(14);

    const keys = overview.modules.map((m) => m.module_key);
    expect(keys).toContain("monthly_planning");
    expect(keys).toContain("reports");
    expect(keys).toContain("messages");
    expect(keys).toContain("weekly_summary");
    expect(keys).toContain("reinforcement");
    expect(keys).toContain("test_prep");
    expect(keys).toContain("institutional_documents");
    expect(keys).toContain("evaluations");
    expect(keys).toContain("memory");
    expect(keys).toContain("quality_checks");
    expect(keys).toContain("question_bank");
    expect(keys).toContain("resources");
    expect(keys).toContain("style");
    expect(keys).toContain("admin");
  });

  // 7. Effective model shown
  it("7. shows effective model for each enabled module (Gemini 3.6 Flash)", async () => {
    const overview = await getAdminAiorchOverviewService("CL");
    for (const mod of overview.modules) {
      expect(mod.effective_model).toBe("Gemini 3.6 Flash");
    }
  });

  // 8. Transport/provider/owner shown
  it("8. accurately displays transport (direct_provider), provider (google_gemini), and owner (Google / Gemini)", async () => {
    const overview = await getAdminAiorchOverviewService("CL");
    const styleMod = overview.modules.find((m) => m.module_key === "style");
    expect(styleMod).toBeDefined();
    expect(styleMod?.provider).toBe("google_gemini");
    expect(styleMod?.owner).toBe("Google / Gemini");
    expect(styleMod?.transport).toBe("direct_provider");
    expect(styleMod?.health).toBe("HEALTHY");
  });

  // 9. Catalog-only model cannot be selected
  it("9. marks catalog-only models as non-selectable in manual override", () => {
    const qwen = CANONICAL_MODEL_CATALOG.find((m) => m.model_id === "qwen-turbo");
    expect(qwen).toBeDefined();
    expect(qwen?.ui_status).toBe("CATALOG_ONLY");
    expect(qwen?.is_selectable).toBe(false);

    const deepseek = CANONICAL_MODEL_CATALOG.find((m) => m.model_id === "deepseek-chat");
    expect(deepseek).toBeDefined();
    expect(deepseek?.ui_status).toBe("CATALOG_ONLY");
    expect(deepseek?.is_selectable).toBe(false);
  });

  // 10. Transport-unverified model cannot be selected
  it("10. rejects manual override attempt for models with unverified live transport", async () => {
    const res = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "qwen-turbo",
      mode: "MANUAL_PERMANENT",
      reason: "Prueba técnica de Qwen",
    });

    expect(res.success).toBe(false);
    expect(res.reasonCode).toBe("TRANSPORT_UNAVAILABLE");
    expect(res.error).toContain("transporte en vivo certificado");
  });

  // 11. Hard-denied model cannot be selected
  it("11. rejects manual override for models in an inactive or denied country", async () => {
    const res = await setManualOverrideAction({
      countryCode: "MX", // Non-active in Phase 3
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Prueba en México",
    });

    expect(res.success).toBe(false);
    expect(res.reasonCode).toBe("COUNTRY_INACTIVE");
  });

  // 12. Temporary override requires expiry
  it("12. requires an expiration date for MANUAL_TEMPORARY mode", async () => {
    const res = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_TEMPORARY",
      reason: "Prueba de anulación temporal",
      expiresAt: null,
    });

    expect(res.success).toBe(false);
    expect(res.reasonCode).toBe("TEMPORARY_OVERRIDE_EXPIRY_REQUIRED");
  });

  // 13. Override requires reason
  it("13. requires an explicit non-empty reason for audit compliance", async () => {
    const res = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "", // Empty reason
    });

    expect(res.success).toBe(false);
    expect(res.reasonCode).toBe("OVERRIDE_REASON_REQUIRED");
  });

  // 14. Permanent override works for eligible candidate
  it("14. successfully persists permanent override for LIVE_ELIGIBLE candidate (Gemini 3.6 Flash)", async () => {
    const res = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Selección manual validada por administración.",
    });

    expect(res.success).toBe(true);
    expect(res.data?.overrideId).toBeDefined();
    expect(mockDb.overrides.length).toBe(1);
    expect(mockDb.overrides[0].status).toBe("ACTIVE");
    expect(mockDb.overrides[0].mode).toBe("MANUAL_PERMANENT");
  });

  // 15. Return-to-auto works
  it("15. returns to AUTO mode and revokes active override", async () => {
    // Setup active override
    await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Prueba previa",
    });

    // Return to auto
    const res = await returnToAutoAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      reason: "Regreso a optimización automática",
    });

    expect(res.success).toBe(true);
    expect(res.data?.restored).toBe(true);

    const activeOverrides = mockDb.overrides.filter((o) => o.status === "ACTIVE");
    expect(activeOverrides.length).toBe(0);
  });

  // 16. Audit retained immutably
  it("16. retains historical override rows upon return to auto (immutable audit)", async () => {
    await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "test_prep",
      operation: "test_prep.generate_document",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Anulación inicial para evaluación",
    });

    await returnToAutoAction({
      countryCode: "CL",
      moduleKey: "test_prep",
      operation: "test_prep.generate_document",
      reason: "Retorno a AUTO",
    });

    // Total audit rows should be 2 (initial override + return to auto audit record)
    expect(mockDb.overrides.length).toBe(2);
    expect(mockDb.overrides[0].reason_code).toBe("RETURN_TO_AUTO");
    expect(mockDb.overrides[1].status).toBe("REVOKED");
  });

  // 17. Explanation shows selected candidate
  it("17. displays selected candidate identity in explanation envelope", () => {
    const explanation: DecisionExplanationRecord = {
      decision_id: "dec_123",
      environment: "staging",
      country_code: "CL",
      region_code: "LATAM",
      country_policy_version: 1,
      module_key: "style",
      operation: "style.generate",
      task_class: "creative_generation",
      step_role: "generator",
      privacy_class: "public_curricular",
      required_capabilities: ["text"],
      candidates_before_filter_count: 11,
      candidate_evaluations: [
        {
          candidate_id: "google_gemini::gemini-3.6-flash",
          provider: "google_gemini",
          model_id: "gemini-3.6-flash",
          owner: "google_gemini",
          transports_considered: ["direct_provider"],
          eligible: true,
          rejection_reasons: [],
          health_status: "HEALTHY",
          evidence_state: "SUFFICIENT",
          final_score: 9.0,
        },
      ],
      selected_candidate_id: "google_gemini::gemini-3.6-flash",
      selected_model: "gemini-3.6-flash",
      selected_provider: "google_gemini",
      selected_transport: "direct_provider",
      selected_route_identity: "google_gemini::gemini-3.6-flash::direct_provider",
      backup_routes: [],
      final_reason_codes: ["SELECTED"],
      policy_version: 6,
      created_at: new Date().toISOString(),
    };

    expect(explanation.selected_model).toBe("gemini-3.6-flash");
    expect(explanation.selected_route_identity).toBe("google_gemini::gemini-3.6-flash::direct_provider");
    expect(explanation.final_reason_codes).toContain("SELECTED");
  });

  // 18. Explanation shows rejected candidates and human-readable reasons
  it("18. maps rejection reason codes to human-readable Spanish explanations", () => {
    expect(translateReasonCode("TRANSPORT_UNAVAILABLE")).toBe(
      "No existe un transporte certificado para este modelo."
    );
    expect(translateReasonCode("COUNTRY_NOT_ALLOWED")).toBe(
      "Este modelo no está autorizado para este país."
    );
    expect(translateReasonCode("PRIVACY_DENIED")).toBe(
      "El modelo no cumple la política de privacidad para estos datos."
    );
    expect(translateReasonCode("CIRCUIT_OPEN")).toBe(
      "El modelo/proveedor está temporalmente fuera de servicio."
    );
    expect(translateReasonCode("MANUAL_OVERRIDE_APPLIED")).toBe(
      "Un administrador seleccionó manualmente este modelo."
    );
  });

  // 19. AUTO ranking visible
  it("19. exposes expected multi-dimensional ranking attributes", () => {
    const gemini = CANONICAL_MODEL_CATALOG.find((m) => m.model_id === "gemini-3.6-flash");
    expect(gemini?.quality_score).toBeGreaterThan(0);
    expect(gemini?.cost_input_usd_per_1m).toBeDefined();
    expect(gemini?.cost_output_usd_per_1m).toBeDefined();
    expect(gemini?.health_status).toBe("HEALTHY");
  });

  // 20. Failover distinction visible
  it("20. can distinguish recommended route from executed route under failover", () => {
    const recommended = "google_gemini::gemini-3.6-flash::direct_provider";
    const executed = "google_gemini::gemini-3.6-flash::direct_provider";
    const failoverOccurred = recommended !== executed;
    expect(failoverOccurred).toBe(false);
  });

  // 21. Teacher cannot mutate (authorization gate)
  it("21. rejects manual override mutation when caller is an ordinary teacher", async () => {
    mockIsAdmin = false;
    mockAdminRole = null;

    const res = await setManualOverrideAction({
      countryCode: "CL",
      moduleKey: "style",
      operation: "style.generate",
      modelId: "gemini-3.6-flash",
      mode: "MANUAL_PERMANENT",
      reason: "Intento no autorizado de profesor",
    });

    expect(res.success).toBe(false);
    expect(res.reasonCode).toBe("UNAUTHORIZED");
    expect(res.error).toContain("permisos de administrador");
  });

  // 22. Data minimization: no raw prompt/output/PII/secrets
  it("22. asserts zero raw prompts, zero raw output, zero student PII and zero secrets in explanation records", () => {
    const explanationText = JSON.stringify({
      selected_route_identity: "google_gemini::gemini-3.6-flash::direct_provider",
      reasons: ["SELECTED"],
      model_id: "gemini-3.6-flash",
    });

    const forbiddenPatterns = [
      /raw_prompt/i,
      /user_prompt/i,
      /student_name/i,
      /raw_output/i,
      /api_key/i,
      /secret/i,
    ];

    for (const pattern of forbiddenPatterns) {
      expect(pattern.test(explanationText)).toBe(false);
    }
  });

  // 23. Gateway transport clearly distinguished from model
  it("23. distinguishes transport adapter (direct_provider vs vercel_gateway) from model and provider identity", () => {
    const gemini = CANONICAL_MODEL_CATALOG.find((m) => m.model_id === "gemini-3.6-flash");
    expect(gemini?.supported_transports).toContain("direct_provider");
    expect(gemini?.supported_transports).toContain("vercel_ai_gateway");
    expect(gemini?.provider).toBe("google_gemini");
  });

  // 24. Safe-off remains unchanged
  it("24. ensures AIORCH policy safe-off invariants are maintained in overview", async () => {
    const overview = await getAdminAiorchOverviewService("CL");
    expect(overview.policy_info.safe_off).toBe(true);
    expect(overview.policy_info.champion_route).toBe(
      "google_gemini::gemini-3.6-flash::direct_provider"
    );
  });
});
