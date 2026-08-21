/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({ userId: "user-123", user: {} }),
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => getGlobalMockSupabase(),
}));

let usageCalls = 0;
vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: any) => {
    usageCalls++;
    return { result: await i.execute() } as any;
  },
}));

let capturedGraphInput: any = null;
vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async function* (input: any) {
      capturedGraphInput = input;
      yield { evaluator: { draftEvaluation: { suggested_grade: "6.5", feedback_for_student: "Excelente trabajo" } } };
    },
  }),
}));

let mockPipelineResult: any = null;
let mockPipelineError: any = null;
vi.mock("@/lib/multimodal/private-attachment-pipeline", () => ({
  processPrivateAttachments: async () => {
    if (mockPipelineError) {
      throw mockPipelineError;
    }
    return mockPipelineResult;
  },
}));

import { runGradingAgent } from "@/app/actions/grading";

let getGlobalMockSupabase: () => any = () => ({});

describe("COMPLETION-06-R3 Terminal Payload Safety & Boundary Suite", () => {
  beforeEach(() => {
    capturedGraphInput = null;
    usageCalls = 0;
    mockPipelineResult = null;
    mockPipelineError = null;

    const mockSupabase = {
      auth: { getUser: async () => ({ data: { user: { id: "user-123" } } }) },
      from: (tableName: string) => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: "c0000000-0000-4000-a000-000000000001", user_id: "user-123", name: "4° Básico A" }, error: null }),
            }),
            in: async () => ({
              data: [
                {
                  id: "a0000000-0000-4000-a000-000000000001",
                  user_id: "user-123",
                  course_id: "c0000000-0000-4000-a000-000000000001",
                  status: "uploaded",
                  declared_mime_type: "image/png",
                  size_bytes: 1024,
                  storage_path: "user-123/att-1.png",
                  expires_at: new Date(Date.now() + 3600000).toISOString(),
                },
              ],
              error: null,
            }),
          }),
        }),
        update: () => ({
          in: async () => ({ data: null, error: null }),
        }),
      }),
      storage: {
        from: () => ({
          download: async () => ({
            data: {
              arrayBuffer: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer,
            },
            error: null,
          }),
          remove: async () => ({ data: null, error: null }),
        }),
      },
    };

    getGlobalMockSupabase = () => mockSupabase;
  });

  it("1. verifica que NINGÚN dato crudo, Base64, URL firmada ni PII llegue al Graph ni al Proveedor", async () => {
    mockPipelineResult = {
      sanitizedText: "Resrollo del Estudiante 4B-001 con RUT [RUT_REDACTADO]",
      attachmentCount: 1,
      redactedCount: 1,
      detectedCategories: ["RUT"],
      totalInputByteLength: 50,
    };

    const stream = runGradingAgent("thread-terminal-payload", {
      title: "Prueba Terminal",
      courseId: "c0000000-0000-4000-a000-000000000001",
      studentResponse: "Texto docente inicial",
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "doc.png",
        },
      ],
    });

    for await (const _ of stream) {}

    expect(capturedGraphInput).not.toBeNull();
    const payloadStr = JSON.stringify(capturedGraphInput);

    // Terminal Payload Verification Assertions
    expect(payloadStr).not.toContain("att-uuid-001");
    expect(payloadStr).not.toContain("base64");
    expect(payloadStr).not.toContain("storage_path");
    expect(payloadStr).not.toContain("signedUrl");
    expect(payloadStr).not.toContain("12.345.678-9");
    expect(payloadStr).not.toContain("juan.perez@escuela.cl");
    expect(payloadStr).not.toContain("+56912345678");

    // Required Safe Fields
    expect(capturedGraphInput.title).toBe("Prueba Terminal");
    expect(capturedGraphInput.studentResponse).toContain("INSTRUCCIONES DE SEGURIDAD APLICADAS");
    expect(capturedGraphInput.studentResponse).toContain("Resrollo del Estudiante 4B-001");
    expect(capturedGraphInput.teacherReviewRequired).toBe(true);
  });

  it("2. verifica que un resultado nulo de la pipeline aborte de forma segura ANTES de llamar al Engine de Usage o al Graph", async () => {
    capturedGraphInput = null;
    usageCalls = 0;
    mockPipelineResult = null;
    mockPipelineError = null;

    const stream = runGradingAgent("thread-fail-early-null", {
      title: "Fail early null test",
      courseId: "c0000000-0000-4000-a000-000000000001",
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "doc.png",
        },
      ],
    });

    for await (const chunk of stream) {
      expect(chunk.error).toBe("No pudimos procesar los adjuntos de forma segura.");
    }

    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("3. verifica que un resultado con sanitizedText inválido aborte de forma segura ANTES de llamar al Engine de Usage o al Graph", async () => {
    capturedGraphInput = null;
    usageCalls = 0;
    mockPipelineResult = { sanitizedText: null };
    mockPipelineError = null;

    const stream = runGradingAgent("thread-fail-early-malformed", {
      title: "Fail early malformed test",
      courseId: "c0000000-0000-4000-a000-000000000001",
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "doc.png",
        },
      ],
    });

    for await (const chunk of stream) {
      expect(chunk.error).toBe("No pudimos procesar los adjuntos de forma segura.");
    }

    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("4. verifica que errores internos lanzados por la pipeline no expongan sentinelas y aborten ANTES de llamar al Engine de Usage o al Graph", async () => {
    capturedGraphInput = null;
    usageCalls = 0;
    mockPipelineResult = null;
    mockPipelineError = new Error("INTERNAL_PIPELINE_SENTINEL_DO_NOT_EXPOSE");

    const stream = runGradingAgent("thread-fail-early-thrown", {
      title: "Fail early thrown test",
      courseId: "c0000000-0000-4000-a000-000000000001",
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "doc.png",
        },
      ],
    });

    for await (const chunk of stream) {
      expect(chunk.error).toBe("No pudimos procesar los adjuntos de forma segura.");
      expect(chunk.error).not.toContain("INTERNAL_PIPELINE_SENTINEL_DO_NOT_EXPOSE");
    }

    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });
});
