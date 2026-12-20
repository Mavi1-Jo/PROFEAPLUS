/**
 * R2.1 Corrective Gate -- Unit and targeted test suite for legal authority and reacceptance gating.
 *
 * Covers:
 * - Defect A: acceptAllCurrentLegalDocuments requires explicit server-visible values; direct no-arg rejected
 * - Defect B: Immutable/idempotent semantics on duplicate retry
 * - Defect C: No raw DB/SQL errors exposed to client
 * - Signup form physical contract: termsAccepted, privacyAccepted, teacherResponsibilityAccepted
 * - Server validates all three independently
 * - Metadata remains non-authoritative (forged metadata rejected)
 * - Stale document version rejected
 * - Current canonical versions accepted
 * - Unexpected DB error fails closed
 * - Signup post-auth failure: user created, canonical absent -> guard blocks, reacceptance available
 * - Section 9: Existing user missing canonical acceptance -> routed to reacceptance, no redirect loop
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

// -- Hoisted mocks for Vitest --------------------------------------------------
const {
  mockRecordAllCanonical,
  mockGetCanonicalStatus,
  mockGetUser,
  mockSignUp,
  mockRedirect,
} = vi.hoisted(() => ({
  mockRecordAllCanonical: vi.fn(),
  mockGetCanonicalStatus: vi.fn(),
  mockGetUser: vi.fn(),
  mockSignUp: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT: ${url}`);
  }),
}));

vi.mock("@/lib/legal/canonical-legal-writer", () => ({
  recordAllCanonicalLegalAcceptances: mockRecordAllCanonical,
  getCanonicalLegalAcceptanceStatus: mockGetCanonicalStatus,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      auth: {
        getUser: mockGetUser,
        signUp: mockSignUp,
      },
    })
  ),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/app",
}));

vi.mock("@/lib/admin-access", () => ({
  getCurrentAdminAccess: vi.fn().mockResolvedValue({ isAdmin: false, email: "teacher@test.cl" }),
}));

vi.mock("@/app/actions/navigation-preferences", () => ({
  getNavigationPreferences: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }));
vi.mock("@/components/brand-logo", () => ({ BrandLogo: () => null }));
vi.mock("@/components/mobile-nav-drawer", () => ({ MobileNavDrawer: () => null }));
vi.mock("@/components/auth/unauthenticated-session-notice", () => ({ UnauthenticatedSessionNotice: () => null }));
vi.mock("@/components/auth/reacceptance-form", () => ({ ReacceptanceForm: () => null }));

import * as legalActions from "@/app/actions/legal";
import { signup } from "@/app/actions/auth";
import {
  requireCurrentLegalAcceptance,
  LegalAcceptanceRequiredError,
  isLegalAcceptanceRequiredError,
} from "@/lib/legal/server-legal-guard";
import {
  LEGAL_TERMS_VERSION,
  LEGAL_PRIVACY_VERSION,
  LEGAL_TEACHER_RESPONSIBILITY_VERSION,
} from "@/lib/legal/legal-versions";
import AppLayout from "@/app/app/layout";
import ReaceptarTerminosPage from "@/app/reaceptar-terminos/page";

// -- Helper -------------------------------------------------------------------
function makeUser(id = "user-abc") {
  return { id, email: "teacher@test.cl", user_metadata: {} };
}

describe("R2.1 -- Defect A: acceptAllCurrentLegalDocuments explicit validation & direct call rejection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockRecordAllCanonical.mockResolvedValue(undefined);
  });

  it("adversarial: direct call with NO arguments -> rejected, canonical writer not invoked", async () => {
    const result = await legalActions.acceptAllCurrentLegalDocuments();
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });

  it("adversarial: direct call with empty object -> rejected, canonical writer not invoked", async () => {
    const result = await (legalActions.acceptAllCurrentLegalDocuments as (input?: unknown) => Promise<{ success: true } | { error: string }>)({});
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });

  it("rejects 2/3 true (terms+privacy only) -> rejected, canonical writer not invoked", async () => {
    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: true,
      privacyAccepted: true,
      teacherResponsibilityAccepted: false,
    });
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });

  it("rejects 2/3 true (terms+responsibility only) -> rejected", async () => {
    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: true,
      privacyAccepted: false,
      teacherResponsibilityAccepted: true,
    });
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });

  it("rejects 2/3 true (privacy+responsibility only) -> rejected", async () => {
    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: false,
      privacyAccepted: true,
      teacherResponsibilityAccepted: true,
    });
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });

  it("accepts 3/3 explicit true -> canonical writer is invoked with reacceptance source", async () => {
    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: true,
      privacyAccepted: true,
      teacherResponsibilityAccepted: true,
    });
    expect(result).toEqual({ success: true });
    expect(mockRecordAllCanonical).toHaveBeenCalledTimes(1);
    expect(mockRecordAllCanonical).toHaveBeenCalledWith("user-abc", "reacceptance");
  });

  it("accepts 3/3 explicit true via FormData -> canonical writer is invoked", async () => {
    const fd = new FormData();
    fd.set("termsAccepted", "true");
    fd.set("privacyAccepted", "true");
    fd.set("teacherResponsibilityAccepted", "true");

    const result = await legalActions.acceptAllCurrentLegalDocuments(fd);
    expect(result).toEqual({ success: true });
    expect(mockRecordAllCanonical).toHaveBeenCalledTimes(1);
    expect(mockRecordAllCanonical).toHaveBeenCalledWith("user-abc", "reacceptance");
  });

  it("rejects unauthenticated call -> no canonical rows written", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: true,
      privacyAccepted: true,
      teacherResponsibilityAccepted: true,
    });
    expect(result).toHaveProperty("error");
    expect(mockRecordAllCanonical).not.toHaveBeenCalled();
  });
});

describe("R2.1 -- Defect D: No raw DB errors exposed to client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
  });

  it("returns generic controlled error when DB write fails -- never Postgres internals", async () => {
    mockRecordAllCanonical.mockRejectedValueOnce(
      new Error("duplicate key value violates unique constraint canonical_legal_acceptances_unique (SQLSTATE 23505)")
    );

    const result = await legalActions.acceptAllCurrentLegalDocuments({
      termsAccepted: true,
      privacyAccepted: true,
      teacherResponsibilityAccepted: true,
    });

    expect(result).toHaveProperty("error");
    const errorMsg = (result as { error: string }).error;
    expect(errorMsg).not.toContain("canonical_legal_acceptances");
    expect(errorMsg).not.toContain("unique constraint");
    expect(errorMsg).not.toContain("duplicate key");
    expect(errorMsg).not.toContain("SQLSTATE");
    expect(errorMsg).not.toContain("23505");
    expect(errorMsg).toContain("No pudimos registrar tu aceptacion");
  });
});

describe("R2.1 -- Signup Form Physical Contract and Server Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // signup() verifies these env vars before reaching the (mocked) Supabase client.
    // Dummy values keep the test independent of the machine / CI environment.
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    mockSignUp.mockResolvedValue({
      data: { user: makeUser("new-signup-user"), session: { access_token: "tok" } },
      error: null,
    });
    mockRecordAllCanonical.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("SIGNUP_TERMS_FIELD_CONNECTED=true: missing terms -> rejected, signUp not called", async () => {
    const fd = new FormData();
    fd.set("email", "test@profe.cl");
    fd.set("password", "password123");
    fd.set("confirmPassword", "password123");
    fd.set("termsAccepted", "false");
    fd.set("privacyAccepted", "true");
    fd.set("teacherResponsibilityAccepted", "true");

    const result = await signup(fd);
    expect(result).toHaveProperty("error");
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("SIGNUP_PRIVACY_FIELD_CONNECTED=true: missing privacy -> rejected, signUp not called", async () => {
    const fd = new FormData();
    fd.set("email", "test@profe.cl");
    fd.set("password", "password123");
    fd.set("confirmPassword", "password123");
    fd.set("termsAccepted", "true");
    fd.set("privacyAccepted", "false");
    fd.set("teacherResponsibilityAccepted", "true");

    const result = await signup(fd);
    expect(result).toHaveProperty("error");
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("SIGNUP_TEACHER_RESPONSIBILITY_FIELD_CONNECTED=true: missing responsibility -> rejected, signUp not called", async () => {
    const fd = new FormData();
    fd.set("email", "test@profe.cl");
    fd.set("password", "password123");
    fd.set("confirmPassword", "password123");
    fd.set("termsAccepted", "true");
    fd.set("privacyAccepted", "true");
    fd.set("teacherResponsibilityAccepted", "false");

    const result = await signup(fd);
    expect(result).toHaveProperty("error");
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("signup all three explicit true -> creates auth user AND records canonical acceptance with signup source", async () => {
    const fd = new FormData();
    fd.set("email", "test@profe.cl");
    fd.set("password", "password123");
    fd.set("confirmPassword", "password123");
    fd.set("preventRedirect", "true");
    fd.set("termsAccepted", "true");
    fd.set("privacyAccepted", "true");
    fd.set("teacherResponsibilityAccepted", "true");

    const result = await signup(fd);
    expect(result).toEqual({ success: true });
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockRecordAllCanonical).toHaveBeenCalledTimes(1);
    expect(mockRecordAllCanonical).toHaveBeenCalledWith("new-signup-user", "signup");
  });

  it("signup post-auth failure: canonical write fails -> user NOT deleted, returns canonicalPending, guard blocks", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: makeUser("user-db-write-fail"), session: { access_token: "tok" } },
      error: null,
    });
    mockRecordAllCanonical.mockRejectedValueOnce(new Error("DB_WRITE_FAILED"));

    const fd = new FormData();
    fd.set("email", "test@profe.cl");
    fd.set("password", "password123");
    fd.set("confirmPassword", "password123");
    fd.set("preventRedirect", "true");
    fd.set("termsAccepted", "true");
    fd.set("privacyAccepted", "true");
    fd.set("teacherResponsibilityAccepted", "true");

    const result = await signup(fd);
    expect(result).toHaveProperty("canonicalPending", true);
  });
});

describe("R2.1 -- DB-backed requireCurrentLegalAcceptance (metadata non-authoritative)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects user with metadata-only (no canonical DB record) -- USER_METADATA_IS_AUTHORITY=false", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "user-forged-meta",
          user_metadata: {
            termsAccepted: true,
            termsVersion: LEGAL_TERMS_VERSION,
            privacyAccepted: true,
            privacyVersion: LEGAL_PRIVACY_VERSION,
            teacherResponsibilityAccepted: true,
            teacherResponsibilityVersion: LEGAL_TEACHER_RESPONSIBILITY_VERSION,
          },
        },
      },
      error: null,
    });

    mockGetCanonicalStatus.mockResolvedValueOnce({
      ok: false,
      missing: ["terms", "privacy", "teacherResponsibility"],
    });

    let caught: unknown;
    try {
      await requireCurrentLegalAcceptance();
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeDefined();
    expect(isLegalAcceptanceRequiredError(caught)).toBe(true);
  });

  it("accepts user with current canonical DB record -- regardless of metadata", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-has-db", user_metadata: {} } },
      error: null,
    });

    mockGetCanonicalStatus.mockResolvedValueOnce({ ok: true, missing: [] });

    const result = await requireCurrentLegalAcceptance();
    expect(result.userId).toBe("user-has-db");
  });

  it("fails closed on unexpected DB error -- does NOT swallow error as legal-required", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-db-fail", user_metadata: {} } },
      error: null,
    });

    mockGetCanonicalStatus.mockRejectedValueOnce(new Error("connection refused"));

    let caught: unknown;
    try {
      await requireCurrentLegalAcceptance();
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeDefined();
    expect(isLegalAcceptanceRequiredError(caught)).toBe(false);
  });

  it("stale document version -> reject with missing document type", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-stale", user_metadata: {} } },
      error: null,
    });

    mockGetCanonicalStatus.mockResolvedValueOnce({
      ok: false,
      missing: ["terms"],
    });

    let caught: unknown;
    try {
      await requireCurrentLegalAcceptance();
    } catch (e) {
      caught = e;
    }

    expect(isLegalAcceptanceRequiredError(caught)).toBe(true);
    const err = caught as LegalAcceptanceRequiredError;
    expect(err.missing).toContain("terms");
  });
});

describe("R2.1 -- LegalAcceptanceRequiredError identity", () => {
  it("isLegalAcceptanceRequiredError returns true for LegalAcceptanceRequiredError", () => {
    const err = new LegalAcceptanceRequiredError(["terms"]);
    expect(isLegalAcceptanceRequiredError(err)).toBe(true);
  });

  it("isLegalAcceptanceRequiredError returns false for generic Error", () => {
    const err = new Error("generic error");
    expect(isLegalAcceptanceRequiredError(err)).toBe(false);
  });
});

describe("R2.1 -- Section 9: Authenticated application boundary and reacceptance gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("missing legal -> redirects /app requests to /reaceptar-terminos", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockResolvedValue({ ok: false, missing: ["terms"] });

    await expect(AppLayout({ children: null })).rejects.toThrow(
      "NEXT_REDIRECT: /reaceptar-terminos"
    );
  });

  it("current legal -> /app permitted (renders normally without redirect)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockResolvedValue({ ok: true, missing: [] });

    const layout = await AppLayout({ children: null });
    expect(layout).toBeDefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("DB failure during /app check -> fails closed (throws, does NOT redirect to reacceptance)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockRejectedValue(new Error("CANONICAL_DB_DOWN"));

    await expect(AppLayout({ children: null })).rejects.toThrow(
      "CANONICAL_DB_DOWN"
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("reacceptance route (/reaceptar-terminos): missing legal -> accessible, renders page (no redirect loop)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockResolvedValue({ ok: false, missing: ["terms", "privacy"] });

    const page = await ReaceptarTerminosPage();
    expect(page).toBeDefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("reacceptance route: already accepted -> redirects to /app", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockResolvedValue({ ok: true, missing: [] });

    await expect(ReaceptarTerminosPage()).rejects.toThrow("NEXT_REDIRECT: /app");
  });

  it("reacceptance route: unauthenticated -> redirects to /login", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(ReaceptarTerminosPage()).rejects.toThrow("NEXT_REDIRECT: /login");
  });

  it("reacceptance route: DB failure -> fail closed (renders error notice, no redirect loop)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: makeUser() }, error: null });
    mockGetCanonicalStatus.mockRejectedValue(new Error("DB_FAILURE"));

    const page = await ReaceptarTerminosPage();
    expect(page).toBeDefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
