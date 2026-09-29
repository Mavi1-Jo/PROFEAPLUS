import { describe, it, expect, beforeEach, vi } from "vitest";

// Mocks for Server Actions
let mockUser: { id: string } | null = { id: "teacher-123" };
let mockStudent: { id: string; course_id: string; guardian_consent_status: string } = {
  id: "student-123",
  course_id: "course-123",
  guardian_consent_status: "PENDING",
};
let mockInsertPayload: Record<string, unknown> | null = null;
let mockUpdatePayload: Record<string, unknown> | null = null;
let mockRpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
let mockRpcFail = false;

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: mockUser }, error: null })),
    },
    from: vi.fn((table: string) => {
      if (table === "students") {
        return {
          insert: vi.fn((payload: Record<string, unknown>) => {
            mockInsertPayload = payload;
            return {
              select: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: { id: "new-student-456" },
                  error: null,
                })),
              })),
            };
          }),
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: mockStudent,
                  error: null,
                })),
              })),
            })),
          })),
          update: vi.fn((payload: Record<string, unknown>) => {
            mockUpdatePayload = payload;
            return {
              eq: vi.fn(() => ({
                eq: vi.fn(async () => ({ error: null })),
              })),
            };
          }),
        };
      }
      return {};
    }),
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      mockRpcCalls.push({ name, args });
      if (mockRpcFail) {
        return { data: null, error: { message: "INTERNAL_RPC_DB_CRASH: constraint violated" } };
      }
      return { data: [{ success: true, decision: args.p_decision }], error: null };
    }),
  })),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      mockRpcCalls.push({ name, args });
      if (mockRpcFail) {
        return { data: null, error: { message: "INTERNAL_SERVICE_RPC_CRASH" } };
      }
      return {
        data: [{
          request_id: "req-123",
          received_at: new Date().toISOString(),
          deadline_at: new Date().toISOString(),
        }],
        error: null,
      };
    }),
  })),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => ({ userId: "teacher-123" })),
  isLegalAcceptanceRequiredError: vi.fn(() => false),
}));

vi.mock("@/lib/entitlement-service", () => ({
  assertResourceWithinLimit: vi.fn(async () => undefined),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-vercel-forwarded-for": "203.0.113.195" })),
}));

import {
  validateConsentExpiryDays,
  CONSENT_EXPIRY_DEFAULT_DAYS,
  MAX_CONSENT_LINK_DAYS,
} from "@/lib/consent/consent-expiry";
import {
  computeArcopFingerprint,
  getArcopHmacSecret,
  extractClientIp,
} from "@/lib/arcop/arcop-fingerprint";
import {
  createStudent,
  updateStudent,
  updateStudentGuardianContact,
} from "@/app/actions/students";
import { submitArcopRequest } from "@/app/actions/arcop";

describe("R5.3 — Consent & ARCOP Unit & Action Behavioral Suite", () => {
  beforeEach(() => {
    process.env.ARCOP_HMAC_SECRET = "synthetic-test-secret-salt-key-minimum-32-chars";
    delete process.env.ARCOP_RATE_LIMIT_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    mockUser = { id: "teacher-123" };
    mockStudent = {
      id: "student-123",
      course_id: "course-123",
      guardian_consent_status: "PENDING",
    };
    mockInsertPayload = null;
    mockUpdatePayload = null;
    mockRpcCalls = [];
    mockRpcFail = false;
  });

  describe("P2-04 & R5.3: Consent expiresInDays Contract & Bounds (Max 30 Days)", () => {
    it("preserves canonical default of 7 days", () => {
      expect(CONSENT_EXPIRY_DEFAULT_DAYS).toBe(7);
      expect(validateConsentExpiryDays(CONSENT_EXPIRY_DEFAULT_DAYS)).toBe(7);
    });

    it("enforces external security policy maximum of 30 days", () => {
      expect(MAX_CONSENT_LINK_DAYS).toBe(30);
      expect(validateConsentExpiryDays(30)).toBe(30);
    });

    it("accepts valid positive integers in [1, 30]", () => {
      expect(validateConsentExpiryDays(1)).toBe(1);
      expect(validateConsentExpiryDays(7)).toBe(7);
      expect(validateConsentExpiryDays(14)).toBe(14);
      expect(validateConsentExpiryDays(29)).toBe(29);
      expect(validateConsentExpiryDays(30)).toBe(30);
    });

    it("strictly rejects 31 days (exceeds max 30)", () => {
      expect(() => validateConsentExpiryDays(31)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("strictly rejects 90 days (previous unverified policy value)", () => {
      expect(() => validateConsentExpiryDays(90)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(91)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(365)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("rejects non-number inputs (string, null, undefined, object)", () => {
      expect(() => validateConsentExpiryDays("7")).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(null)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(undefined)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays({})).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("rejects NaN, Infinity, and -Infinity", () => {
      expect(() => validateConsentExpiryDays(NaN)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(Infinity)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(-Infinity)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("rejects 0 and negative integers", () => {
      expect(() => validateConsentExpiryDays(0)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(-1)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(-100)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("rejects fractional/float numbers", () => {
      expect(() => validateConsentExpiryDays(0.5)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(7.2)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(14.99)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
      expect(() => validateConsentExpiryDays(29.9)).toThrow(/INVALID_EXPIRES_IN_DAYS/);
    });

    it("prevents JS Date overflow and Invalid Date", () => {
      const now = Date.now();
      const validDays = validateConsentExpiryDays(30);
      const computedDate = new Date(now + validDays * 24 * 60 * 60 * 1000);
      expect(computedDate.getTime()).toBeGreaterThan(now);
      expect(isNaN(computedDate.getTime())).toBe(false);
      expect(computedDate.getFullYear()).toBeGreaterThanOrEqual(2026);
      expect(computedDate.getFullYear()).toBeLessThanOrEqual(2027);
    });
  });

  describe("P2-03, H-05 & R5.3: Dedicated ARCOP_HMAC_SECRET Contract (Section 15)", () => {
    it("retrieves server-only secret from ARCOP_HMAC_SECRET without fallbacks", () => {
      const secret = getArcopHmacSecret();
      expect(secret).toBe("synthetic-test-secret-salt-key-minimum-32-chars");
    });

    it("proves secret is never exposed via NEXT_PUBLIC variable", () => {
      expect(process.env.NEXT_PUBLIC_ARCOP_HMAC_SECRET).toBeUndefined();
    });

    it("fails closed when ARCOP_HMAC_SECRET is missing (no hardcoded fallback in helper)", () => {
      delete process.env.ARCOP_HMAC_SECRET;
      expect(() => getArcopHmacSecret()).toThrow(/MISSING_ARCOP_SECRET/);
    });

    it("strictly refuses to fall back to ARCOP_RATE_LIMIT_SECRET", () => {
      delete process.env.ARCOP_HMAC_SECRET;
      process.env.ARCOP_RATE_LIMIT_SECRET = "legacy-rate-limit-secret-that-must-be-ignored";
      expect(() => getArcopHmacSecret()).toThrow(/MISSING_ARCOP_SECRET/);
    });

    it("strictly refuses to fall back to SUPABASE_SERVICE_ROLE_KEY (key separation)", () => {
      delete process.env.ARCOP_HMAC_SECRET;
      process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key-that-must-never-be-used-as-arcop-hmac";
      expect(() => getArcopHmacSecret()).toThrow(/MISSING_ARCOP_SECRET/);
    });
  });

  describe("P2-03, H-05 & R5.3: Vercel-Controlled IP Extraction & Composite Identity", () => {
    it("computes a deterministic 64-character SHA-256 HMAC fingerprint", () => {
      const ip = "192.168.1.100";
      const email = "apoderado@test.cl";
      const fp1 = computeArcopFingerprint(ip, email);
      const fp2 = computeArcopFingerprint(ip, email);

      expect(fp1).toHaveLength(64);
      expect(fp1).toMatch(/^[0-9a-f]{64}$/);
      expect(fp1).toBe(fp2);
    });

    it("produces distinct fingerprints for distinct emails on same IP", () => {
      const ip = "200.89.70.15";
      const fp1 = computeArcopFingerprint(ip, "user1@test.cl");
      const fp2 = computeArcopFingerprint(ip, "user2@test.cl");
      expect(fp1).not.toBe(fp2);
    });

    it("produces distinct fingerprints for distinct IPs on same email", () => {
      const email = "applicant@test.cl";
      const fp1 = computeArcopFingerprint("192.168.1.100", email);
      const fp2 = computeArcopFingerprint("192.168.1.101", email);
      expect(fp1).not.toBe(fp2);
    });

    it("proves composite fingerprint does NOT contain raw IP or raw email", () => {
      const ip = "200.89.70.15";
      const email = "sensitive.email@colegio.cl";
      const fp = computeArcopFingerprint(ip, email);
      expect(fp).not.toContain(ip);
      expect(fp).not.toContain("200.89");
      expect(fp).not.toContain(email);
      expect(fp).not.toContain("sensitive");
    });

    it("extracts client IP prioritizing x-vercel-forwarded-for over other headers", () => {
      const headersVercelPriority = new Headers({
        "x-vercel-forwarded-for": "203.0.113.10",
        "x-real-ip": "198.51.100.99",
        "x-forwarded-for": "192.0.2.1, 198.51.100.99",
      });
      expect(extractClientIp(headersVercelPriority)).toBe("203.0.113.10");

      const headersRealIpFallback = new Headers({
        "x-real-ip": "198.51.100.99",
        "x-forwarded-for": "192.0.2.1",
      });
      expect(extractClientIp(headersRealIpFallback)).toBe("198.51.100.99");

      const headersFallback = new Headers();
      expect(extractClientIp(headersFallback)).toBe("127.0.0.1");
    });
  });

  describe("P2-08 & R5.3: Actual Server Actions Behavioral Suite (Section 17)", () => {
    it("createStudent: initial row is PENDING; non-pending delegates to atomic RPC; failures do not leak raw error (ACTUAL_CREATE_STUDENT_ACTION_TEST)", async () => {
      const fd = new FormData();
      fd.set("first_name", "Lucas");
      fd.set("last_name", "Perez");
      fd.set("guardian_consent_status", "GRANTED");

      const res = await createStudent("course-123", fd);
      expect(res.success).toBe(true);

      // Verify initial row creation explicitly used PENDING
      expect(mockInsertPayload).not.toBeNull();
      expect(mockInsertPayload!.guardian_consent_status).toBe("PENDING");

      // Verify atomic RPC was called for the explicit GRANTED decision
      const attestCall = mockRpcCalls.find(c => c.name === "profea_attest_student_consent");
      expect(attestCall).toBeDefined();
      expect(attestCall!.args.p_decision).toBe("GRANTED");
      expect(attestCall!.args.p_student_id).toBe("new-student-456");

      // Test RPC failure: must return controlled message, not raw internal error
      mockRpcCalls = [];
      mockRpcFail = true;
      const failRes = await createStudent("course-123", fd);
      expect(failRes.error).toBeDefined();
      expect(failRes.error).toBe("Estudiante creado en estado PENDIENTE, pero no se pudo registrar el consentimiento. Intenta nuevamente.");
      expect(failRes.error).not.toContain("INTERNAL_RPC_DB_CRASH");
      expect(failRes.error).not.toContain("constraint violated");
    });

    it("updateStudent: generic payload excludes consent status; consent change delegates to atomic RPC (ACTUAL_UPDATE_STUDENT_ACTION_TEST)", async () => {
      const fd = new FormData();
      fd.set("first_name", "Lucas Modificado");
      fd.set("guardian_consent_status", "REVOKED");

      const res = await updateStudent("student-123", fd);
      expect(res.success).toBe(true);

      // Verify generic update does NOT contain guardian_consent_status
      expect(mockUpdatePayload).not.toBeNull();
      expect(mockUpdatePayload!.first_name).toBe("Lucas Modificado");
      expect(mockUpdatePayload!.guardian_consent_status).toBeUndefined();

      // Verify atomic RPC was called for the REVOKED transition
      const attestCall = mockRpcCalls.find(c => c.name === "profea_attest_student_consent");
      expect(attestCall).toBeDefined();
      expect(attestCall!.args.p_decision).toBe("REVOKED");
      expect(attestCall!.args.p_student_id).toBe("student-123");

      // Test RPC failure: must return controlled message without raw DB message
      mockRpcCalls = [];
      mockRpcFail = true;
      const failRes = await updateStudent("student-123", fd);
      expect(failRes.error).toBe("No se pudo registrar el consentimiento. Intenta nuevamente.");
      expect(failRes.error).not.toContain("INTERNAL_RPC_DB_CRASH");
    });

    it("updateStudentGuardianContact: contact-only does NOT call RPC; changed consent calls RPC (ACTUAL_CONTACT_ACTION_TEST)", async () => {
      // 1. Contact-only update (consent_status not changed from current PENDING)
      const resContactOnly = await updateStudentGuardianContact("student-123", {
        guardian_name: "Francisca",
        guardian_phone: "+56912345678",
        guardian_relationship: "madre",
      });
      expect(resContactOnly.success).toBe(true);
      expect(mockUpdatePayload!.guardian_name).toBe("Francisca");
      expect(mockUpdatePayload!.guardian_consent_status).toBeUndefined();

      // Verify profea_attest_student_consent was NOT called
      const attestCall1 = mockRpcCalls.find(c => c.name === "profea_attest_student_consent");
      expect(attestCall1).toBeUndefined();

      // 2. Contact + changed consent status
      mockRpcCalls = [];
      const resWithConsent = await updateStudentGuardianContact("student-123", {
        guardian_name: "Francisca",
        guardian_phone: "+56912345678",
        guardian_relationship: "madre",
        consent_status: "GRANTED",
      });
      expect(resWithConsent.success).toBe(true);

      // Verify profea_attest_student_consent WAS called
      const attestCall2 = mockRpcCalls.find(c => c.name === "profea_attest_student_consent");
      expect(attestCall2).toBeDefined();
      expect(attestCall2!.args.p_decision).toBe("GRANTED");

      // Test RPC failure: returns controlled message
      mockRpcCalls = [];
      mockRpcFail = true;
      const failRes = await updateStudentGuardianContact("student-123", {
        guardian_name: "Francisca",
        guardian_phone: "+56912345678",
        consent_status: "GRANTED",
      });
      expect(failRes.success).toBe(false);
      expect(failRes.error).toBe("No se pudo registrar el consentimiento. Intenta nuevamente.");
      expect(failRes.error).not.toContain("INTERNAL_RPC_DB_CRASH");
    });

    it("submitArcopRequest: public action succeeds without login and calls server-only service RPC (PUBLIC_ARCOP_SERVER_ACTION_WITHOUT_LOGIN)", async () => {
      mockUser = null; // Unauthenticated citizen in browser
      mockRpcCalls = [];

      const res = await submitArcopRequest({
        requesterEmail: "citizen@example.cl",
        requesterName: "Carlos Gonzalez",
        requesterType: "APODERADO",
        rightExercised: "ACCESO",
        details: "Solicito acceso formal a mis datos conforme a la Ley 21.719.",
      });

      expect(res.success).toBe(true);
      expect(res.requestId).toBe("req-123");
      expect(res.trackingToken).toHaveLength(64);

      // Verify RPC was invoked via service client with server-computed fingerprint
      const arcopRpc = mockRpcCalls.find(c => c.name === "profea_submit_arcop_request");
      expect(arcopRpc).toBeDefined();
      expect(arcopRpc!.args.p_requester_email).toBe("citizen@example.cl");
      expect(arcopRpc!.args.p_fingerprint).toBeDefined();
      expect((arcopRpc!.args.p_fingerprint as string)).toHaveLength(64);
    });
  });
});
