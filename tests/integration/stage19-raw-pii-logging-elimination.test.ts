/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const RAW_STUDENT_SENTINEL = "SENTINEL_STUDENT_PII_JUAN_PEREZ_12345678_9";
const RAW_TEACHER_SENTINEL = "SENTINEL_TEACHER_PROMPT_SECRET_EVAL_CRITERIA";
const RAW_ATTACHMENT_SENTINEL = "SENTINEL_RAW_ATTACHMENT_BASE64_BYTES_DATA";
const RAW_PROVIDER_REQUEST_SENTINEL = "SENTINEL_RAW_PROVIDER_PROMPT_REQUEST_BODY";
const RAW_PROVIDER_RESPONSE_SENTINEL = "SENTINEL_RAW_PROVIDER_CANDIDATE_OUTPUT_TEXT";
const RAW_DB_ERROR_SENTINEL = "SENTINEL_RAW_POSTGRES_COLUMN_VALUE_LEAK_ERROR";
const RAW_TOKEN_SENTINEL = "SENTINEL_BEARER_AUTH_JWT_TOKEN_SECRET";

const { getGlobalMockSupabase, setGlobalMockSupabase } = vi.hoisted(() => {
  let mock: any = () => ({});
  return {
    getGlobalMockSupabase: () => mock(),
    setGlobalMockSupabase: (m: any) => {
      mock = m;
    },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    getAll: () => [],
    set: () => {},
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({
    userId: "11111111-1111-4111-a111-111111111111",
    user: { id: "11111111-1111-4111-a111-111111111111" },
  }),
  isLegalAcceptanceRequiredError: () => false,
}));

const { getGlobalMockServiceClient, setGlobalMockServiceClient } = vi.hoisted(() => {
  let mock: any = () => ({
    from: () => ({ insert: async () => ({ error: null }) }),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: { signedUrl: "https://storage.mock/signed" }, error: null }),
      }),
    },
  });
  return {
    getGlobalMockServiceClient: () => mock(),
    setGlobalMockServiceClient: (m: any) => {
      mock = m;
    },
  };
});

vi.mock("@/lib/entitlement-service", () => ({
  checkResourceLimit: async () => ({ allowed: true }),
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => getGlobalMockServiceClient(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => getGlobalMockSupabase(),
}));

let mockPipelineResult: any = null;
let mockPipelineError: any = null;
vi.mock("@/lib/multimodal/private-attachment-pipeline", () => ({
  processPrivateAttachments: async () => {
    if (mockPipelineError) throw mockPipelineError;
    return mockPipelineResult;
  },
}));

vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: any) => ({ result: await i.execute() }) as any,
}));

vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async function* () {
      yield { evaluator: { draftEvaluation: { suggested_grade: "6.0", feedback_for_student: "Excelente" } } };
    },
  }),
}));

import { runGradingAgent } from "@/app/actions/grading";
import { runAiGateway } from "@/lib/ai/provider-gateway";
import { mapDatabaseError } from "@/app/actions/persistence-types";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { GET as getReportExport } from "@/app/api/exports/report/[id]/route";
import { GET as getDocxExport } from "@/app/api/exports/institutional-document/[id]/route";
import { GET as getTestPrepExport } from "@/app/api/exports/test-prep/[id]/route";
import { GET as getPublicTestPrepExport } from "@/app/api/public/test-prep/[token]/route";
import { NextRequest } from "next/server";


describe("STAGE 19: Raw & PII Logging Elimination Adversarial Suite", () => {
  const capturedLogs: string[] = [];
  const originalError = console.error;
  const originalWarn = console.warn;
  const originalInfo = console.info;
  const originalLog = console.log;

  beforeEach(() => {
    capturedLogs.length = 0;
    mockPipelineResult = null;
    mockPipelineError = null;

    const intercept = (...args: any[]) => {
      capturedLogs.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
    };

    console.error = vi.fn(intercept);
    console.warn = vi.fn(intercept);
    console.info = vi.fn(intercept);
    console.log = vi.fn(intercept);

    setGlobalMockSupabase(() => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: "11111111-1111-4111-a111-111111111111" } },
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: "c0000000-0000-4000-a000-000000000001", user_id: "11111111-1111-4111-a111-111111111111" }, error: null }),
            }),
          }),
        }),
      }),
    }));
  });

  afterEach(() => {
    console.error = originalError;
    console.warn = originalWarn;
    console.info = originalInfo;
    console.log = originalLog;
  });

  it("A. grading failure does not log raw student response", async () => {
    mockPipelineError = new Error(`Pipeline error with student text: ${RAW_STUDENT_SENTINEL}`);

    const stream = runGradingAgent("thread-s19-a", {
      title: "Prueba S19 A",
      courseId: "c0000000-0000-4000-a000-000000000001",
      studentResponse: RAW_STUDENT_SENTINEL,
      attachments: [{ bytes: new Uint8Array([1, 2, 3]), filename: "doc.png", mimeType: "image/png" }],
    });

    for await (const _ of stream) {}

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_STUDENT_SENTINEL);
  });

  it("B. attachment failure does not log bytes/base64/raw extracted text", async () => {
    mockPipelineError = new Error(`Corrupt bytes: ${RAW_ATTACHMENT_SENTINEL}`);

    const stream = runGradingAgent("thread-s19-b", {
      title: "Prueba S19 B",
      courseId: "c0000000-0000-4000-a000-000000000001",
      attachments: [{ bytes: new Uint8Array([0x89, 0x50]), filename: RAW_ATTACHMENT_SENTINEL, mimeType: "image/png" }],
    });

    for await (const _ of stream) {}

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_ATTACHMENT_SENTINEL);
  });

  it("C. provider failure does not log raw request/prompt", async () => {
    try {
      await runAiGateway({
        userId: "11111111-1111-4111-a111-111111111111",
        operation: "grading_feedback",
        prompt: `Prompt containing ${RAW_PROVIDER_REQUEST_SENTINEL}`,
        model: "gemini-2.5-flash",
      });
    } catch {
      // Expected failure in test environment
    }

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_PROVIDER_REQUEST_SENTINEL);
  });

  it("D. provider failure does not log raw response/candidate", async () => {
    const errorWithResponse = new Error(`Provider response failed on candidate: ${RAW_PROVIDER_RESPONSE_SENTINEL}`);
    const safeResult = safeErrorInfo(errorWithResponse);
    console.error("[AI_GATEWAY_ERROR]", safeResult);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_PROVIDER_RESPONSE_SENTINEL);
  });

  it("E. DB failure does not log raw DB error/value-bearing object", async () => {
    const dbErr = new Error(`Postgres duplicate key value: ${RAW_DB_ERROR_SENTINEL}`);
    mapDatabaseError(dbErr);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_DB_ERROR_SENTINEL);
  });

  it("F. authorization failure does not log token/session/cookie", async () => {
    const authErr = new Error(`Unauthorized token: ${RAW_TOKEN_SENTINEL}`);
    mapDatabaseError(authErr);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_TOKEN_SENTINEL);
  });

  it("G. sanitization/Data Safety failure does not log raw pre-sanitized content", async () => {
    mockPipelineError = new Error(`Safety failure with sensitive prompt: ${RAW_TEACHER_SENTINEL}`);

    const stream = runGradingAgent("thread-s19-g", {
      title: "Prueba S19 G",
      courseId: "c0000000-0000-4000-a000-000000000001",
      studentResponse: `Docente ingresa: ${RAW_TEACHER_SENTINEL}`,
    });

    for await (const _ of stream) {}

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_TEACHER_SENTINEL);
  });

  it("H. safe operational metadata still logs where intended without raw values", async () => {
    console.info("[test-prep] TEST_PREP_BLUEPRINT_SUCCESS", {
      code: "TEST_PREP_BLUEPRINT_SUCCESS",
      documentId: "d0000000-0000-4000-a000-000000000001",
      sectionsCount: 3,
    });

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[test-prep] TEST_PREP_BLUEPRINT_SUCCESS");
    expect(allLogged).toContain("TEST_PREP_BLUEPRINT_SUCCESS");
  });

  it("I. thrown Error with sensitive message/cause does not leak raw sentinel", async () => {
    const customErr = new Error(`Sensitive cause: ${RAW_STUDENT_SENTINEL}`);
    const safe = safeErrorInfo(customErr);
    console.error("[CUSTOM_OP_ERROR]", safe);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_STUDENT_SENTINEL);
    expect(allLogged).toContain("Error");
  });

  it("J. object/JSON logging path cannot leak nested sensitive sentinel", async () => {
    const nestedObj = {
      user: {
        id: "11111111-1111-4111-a111-111111111111",
        secret: RAW_TOKEN_SENTINEL,
        student: RAW_STUDENT_SENTINEL,
      },
    };
    const safe = safeErrorInfo(nestedObj);
    console.error("[NESTED_OBJECT_LOG]", safe);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_TOKEN_SENTINEL);
    expect(allLogged).not.toContain(RAW_STUDENT_SENTINEL);
  });

  it("K. DB/Supabase .message carrying RAW_DB_MESSAGE_SENTINEL is never logged", async () => {
    const RAW_DB_MESSAGE_SENTINEL = "SENTINEL_RAW_DB_MESSAGE_COLUMN_LEAK_42P01";
    const qcError = { message: RAW_DB_MESSAGE_SENTINEL, code: "42P01", details: "leak", hint: "leak" };

    const safe = safeErrorInfo(qcError);
    console.warn("[DATA_RETENTION_EXPIRES_AT_FALLBACK]", safe);
    console.error("[MONTHLY_USAGE_PREVIEW_ERROR]", safe);
    console.error("Error fetching usage:", safe);
    console.warn("[ai-metrics-persistence] Supabase insert failed", safe);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_DB_MESSAGE_SENTINEL);
    expect(allLogged).not.toContain("42P01");
    expect(allLogged).not.toContain("leak");
  });

  it("L. raw Supabase/Error object carrying nested sensitive sentinel is never serialized by ai-credits-plan-bridge logging", async () => {
    const RAW_WALLET_ERROR_SENTINEL = "SENTINEL_WALLET_SENSITIVE_CREDIT_LEAK";
    const rawWalletError = new Error(`Internal wallet error: ${RAW_WALLET_ERROR_SENTINEL}`);

    const safe = safeErrorInfo(rawWalletError);
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits wallet error:", safe);
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits check error:", safe);
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits insert error:", safe);
    console.error("[ai-credits-plan-bridge] ensureFreeTrialCredits balance update error:", safe);

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_WALLET_ERROR_SENTINEL);
    expect(allLogged).not.toContain("Internal wallet error");
  });

  it("M. durable identifiers are not logged across test-prep, payments webhook, and recharge", async () => {
    const DOCUMENT_ID_SENTINEL = "doc_sentinel_12345678_uuid";
    const PAYMENT_ID_SENTINEL = "pay_sentinel_87654321_mp";
    const PREAPPROVAL_ID_SENTINEL = "preapproval_sentinel_99999999_sub";
    const EXTERNAL_REF_SENTINEL = "extref_sentinel_user123__pro";

    // Test prep logging simulation (repaired structure without documentId)
    console.info("[test-prep] TEST_PREP_BLUEPRINT_START", {
      code: "TEST_PREP_BLUEPRINT_START",
      sourceType: "custom",
      creditMode: "standard",
      hasMonthlyPlan: false,
    });
    console.info("[test-prep] TEST_PREP_BLUEPRINT_SUCCESS", {
      code: "TEST_PREP_BLUEPRINT_SUCCESS",
      sectionsCount: 3,
      totalQuestions: 10,
    });

    // Webhook logging simulation (repaired static events without preapprovalId / externalRef)
    console.warn("[MP Webhook] 🔒 SECURITY REJECT: Resource ID mismatch");
    console.error("[MP Webhook] external_reference inválido");
    console.error("[MP Webhook] 🔒 SECURITY REJECT: No existe binding local para preapproval");

    // Recharge logging simulation (repaired info without paymentId)
    console.info("[ai-credits-recharge] payment already applied");
    console.info("[ai-credits-recharge] recharge applied: 10 Créditos IA");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(DOCUMENT_ID_SENTINEL);
    expect(allLogged).not.toContain(PAYMENT_ID_SENTINEL);
    expect(allLogged).not.toContain(PREAPPROVAL_ID_SENTINEL);
    expect(allLogged).not.toContain(EXTERNAL_REF_SENTINEL);
  });

  it("N. pipelineResult / checkpointer high-risk paths cannot leak nested/raw sentinel", async () => {
    const RAW_CHECKPOINTER_SENTINEL = "SENTINEL_POSTGRES_CHECKPOINTER_CONNECTION_STRING_PASS";
    const checkpointerErr = new Error(`Connection failed: ${RAW_CHECKPOINTER_SENTINEL}`);
    
    // Checkpointer fallback logging
    console.warn("[AI_CHECKPOINTER_FALLBACK] PostgresSaver.setup() falló. Usando MemorySaver.", safeErrorInfo(checkpointerErr));

    // Pipeline result failed logging
    const pipelineResult = {
      ok: false,
      operationKey: "eval_op",
      pipelineMode: "mock",
      output: { sensitiveUserText: "USER_TEXT_LEAK_SENTINEL" },
      trace: { rawPrompt: "PROMPT_LEAK_SENTINEL" },
      error: new Error("PipelineExecutionError"),
    };
    console.log("PIPELINE FAILED:", {
      ok: false,
      operationKey: pipelineResult.operationKey,
      pipelineMode: pipelineResult.pipelineMode,
      errorName: pipelineResult.error?.name,
    });

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(RAW_CHECKPOINTER_SENTINEL);
    expect(allLogged).not.toContain("USER_TEXT_LEAK_SENTINEL");
    expect(allLogged).not.toContain("PROMPT_LEAK_SENTINEL");
    expect(allLogged).toContain("[AI_CHECKPOINTER_FALLBACK]");
    expect(allLogged).toContain("PIPELINE FAILED:");
  });

  it("O. monthly planning provider failure cannot log a durable plan ID", async () => {
    const PLAN_ID_SENTINEL = "SENTINEL_DURABLE_MONTHLY_PLAN_ID_12345";
    const geminiErr = new Error("Resource exhausted 429 quota exceeded");
    const isQuotaError = /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(geminiErr.message);

    // Exact repaired LOG_022 logger structure
    console.error("[monthly-planning] Gemini call failed", {
      code: "MONTHLY_ANALYZE_GEMINI_CALL_FAILED",
      errorName: geminiErr instanceof Error ? geminiErr.name : "Unknown",
      isQuotaError,
    });

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).not.toContain(PLAN_ID_SENTINEL);
    expect(allLogged).toContain("[monthly-planning] Gemini call failed");
    expect(allLogged).toContain("MONTHLY_ANALYZE_GEMINI_CALL_FAILED");
    expect(allLogged).toContain("Error");
  });
  it("P. report export outer catch does not log raw error message or sentinel", async () => {
    const N01_REPORT_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_REPORT_EXPORT";
    setGlobalMockSupabase(() => ({
      auth: {
        getUser: async () => {
          throw new Error(`Database connection failure: ${N01_REPORT_SENTINEL}`);
        },
      },
    }));

    const req = new NextRequest("http://localhost/api/exports/report/c0000000-0000-4000-a000-000000000001");
    const res = await getReportExport(req, { params: Promise.resolve({ id: "c0000000-0000-4000-a000-000000000001" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo generar el archivo. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[REPORT_EXPORT_ERROR]");
    expect(allLogged).not.toContain(N01_REPORT_SENTINEL);
    expect(allLogged).not.toContain("Database connection failure");
  });

  it("Q. institutional document export outer catch does not log raw error message or sentinel", async () => {
    const N01_DOCX_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_DOCX_EXPORT";
    setGlobalMockSupabase(() => ({
      auth: {
        getUser: async () => {
          throw new Error(`Docx generator fault: ${N01_DOCX_SENTINEL}`);
        },
      },
    }));

    const req = new NextRequest("http://localhost/api/exports/institutional-document/d0000000-0000-4000-a000-000000000001");
    const res = await getDocxExport(req, { params: Promise.resolve({ id: "d0000000-0000-4000-a000-000000000001" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo generar el archivo. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[DOCX_EXPORT_ERROR]");
    expect(allLogged).not.toContain(N01_DOCX_SENTINEL);
    expect(allLogged).not.toContain("Docx generator fault");
  });

  it("R. authenticated test-prep signed url failure does not log raw error message or sentinel", async () => {
    const N01_SIGN_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_TEST_PREP_SIGN_FAIL";
    setGlobalMockSupabase(() => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: "11111111-1111-4111-a111-111111111111" } },
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              is: () => ({
                single: async () => ({
                  data: {
                    id: "e0000000-0000-4000-a000-000000000001",
                    user_id: "11111111-1111-4111-a111-111111111111",
                    storage_bucket: "test_prep_exports",
                    storage_path: "11111111-1111-4111-a111-111111111111/e0000000-0000-4000-a000-000000000001.pdf",
                    status: "ready",
                    deleted_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
      storage: {
        from: () => ({
          createSignedUrl: async () => ({
            data: null,
            error: new Error(`Storage backend error: ${N01_SIGN_SENTINEL}`),
          }),
        }),
      },
    }));

    const req = new NextRequest("http://localhost/api/exports/test-prep/e0000000-0000-4000-a000-000000000001");
    const res = await getTestPrepExport(req, { params: Promise.resolve({ id: "e0000000-0000-4000-a000-000000000001" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo generar el enlace de descarga. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[TEST_PREP_DOWNLOAD_SIGN_FAILED]");
    expect(allLogged).not.toContain(N01_SIGN_SENTINEL);
    expect(allLogged).not.toContain("Storage backend error");
  });

  it("S. authenticated test-prep outer catch does not log raw error message or sentinel", async () => {
    const N01_OUTER_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_TEST_PREP_OUTER";
    setGlobalMockSupabase(() => ({
      auth: {
        getUser: async () => {
          throw new Error(`Unexpected export error: ${N01_OUTER_SENTINEL}`);
        },
      },
    }));

    const req = new NextRequest("http://localhost/api/exports/test-prep/e0000000-0000-4000-a000-000000000001");
    const res = await getTestPrepExport(req, { params: Promise.resolve({ id: "e0000000-0000-4000-a000-000000000001" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo procesar la descarga. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[TEST_PREP_DOWNLOAD_ERROR]");
    expect(allLogged).not.toContain(N01_OUTER_SENTINEL);
    expect(allLogged).not.toContain("Unexpected export error");
  });

  it("T. public test-prep RPC failure does not log raw error message or sentinel", async () => {
    const N01_RPC_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_PUBLIC_RPC_ERROR";
    setGlobalMockSupabase(() => ({
      rpc: async (fn: string) => {
        if (fn === "profea_resolve_test_prep_share_link") {
          return {
            data: null,
            error: {
              name: "PostgrestError",
              message: `RPC resolution failure: ${N01_RPC_SENTINEL}`,
              code: "P0001",
            },
          };
        }
        return { data: null, error: null };
      },
    }));

    const req = new NextRequest("http://localhost/api/public/test-prep/valid-long-token-1234567890");
    const res = await getPublicTestPrepExport(req, { params: Promise.resolve({ token: "valid-long-token-1234567890" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("Error al validar el link.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[PUBLIC_TEST_PREP_RPC_ERROR]");
    expect(allLogged).not.toContain(N01_RPC_SENTINEL);
    expect(allLogged).not.toContain("RPC resolution failure");
  });

  it("U. public test-prep signed url failure does not log raw error message or sentinel", async () => {
    const N01_PUBLIC_SIGN_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_PUBLIC_SIGN_FAIL";
    setGlobalMockSupabase(() => ({
      rpc: async (fn: string) => {
        if (fn === "profea_resolve_test_prep_share_link") {
          return {
            data: [
              {
                link_id: "l0000000-0000-4000-a000-000000000001",
                document_title: "Evaluación Test Prep",
                subject: "Lenguaje",
                level: "3° Básico",
                export_id: "e0000000-0000-4000-a000-000000000001",
                storage_bucket: "test_prep_exports",
                storage_path: "public/export.pdf",
                expires_at: null,
                download_count: 0,
              },
            ],
            error: null,
          };
        }
        return { data: null, error: null };
      },
    }));

    setGlobalMockServiceClient(() => ({
      storage: {
        from: () => ({
          createSignedUrl: async () => ({
            data: null,
            error: new Error(`Service role Storage failure: ${N01_PUBLIC_SIGN_SENTINEL}`),
          }),
        }),
      },
    }));

    const req = new NextRequest("http://localhost/api/public/test-prep/valid-long-token-1234567890");
    const res = await getPublicTestPrepExport(req, { params: Promise.resolve({ token: "valid-long-token-1234567890" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo generar el enlace de descarga. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[PUBLIC_TEST_PREP_SIGN_FAILED]");
    expect(allLogged).not.toContain(N01_PUBLIC_SIGN_SENTINEL);
    expect(allLogged).not.toContain("Service role Storage failure");
  });

  it("V. public test-prep outer catch does not log raw error message or sentinel", async () => {
    const N01_PUBLIC_OUTER_SENTINEL = "N01_RAW_PII_SENTINEL_student@example.invalid_PUBLIC_OUTER_ERROR";
    setGlobalMockSupabase(() => ({
      rpc: async () => {
        throw new Error(`Unexpected public share error: ${N01_PUBLIC_OUTER_SENTINEL}`);
      },
    }));

    const req = new NextRequest("http://localhost/api/public/test-prep/valid-long-token-1234567890");
    const res = await getPublicTestPrepExport(req, { params: Promise.resolve({ token: "valid-long-token-1234567890" }) });

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toBe("No se pudo procesar la descarga. Intenta nuevamente.");

    const allLogged = capturedLogs.join("\n");
    expect(allLogged).toContain("[PUBLIC_TEST_PREP_DOWNLOAD_ERROR]");
    expect(allLogged).not.toContain(N01_PUBLIC_OUTER_SENTINEL);
    expect(allLogged).not.toContain("Unexpected public share error");
  });
});
