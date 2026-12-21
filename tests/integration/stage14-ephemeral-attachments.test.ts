/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach } from "vitest";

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
      yield { evaluator: { draftEvaluation: { suggested_grade: "6.0", feedback_for_student: "Buen trabajo" } } };
    },
  }),
}));

let mockPipelineResult: any = null;
let mockPipelineError: any = null;
let pipelineCalls = 0;
let courseIsOwned = true;
vi.mock("@/lib/multimodal/private-attachment-pipeline", () => ({
  processPrivateAttachments: async () => {
    pipelineCalls++;
    if (mockPipelineError) {
      throw mockPipelineError;
    }
    return mockPipelineResult;
  },
}));

import { runGradingAgent } from "@/app/actions/grading";
import {
  createAttachmentUploadSession,
  finalizeAttachmentUpload,
  deletePrivateAttachment,
} from "@/app/actions/grading-attachments";

describe("STAGE 14: Active Attachment Flow -> EPHEMERAL ONLY Suite", () => {
  const teacherA = { id: "11111111-1111-4111-a111-111111111111" };
  const courseAId = "c0000000-0000-4000-a000-000000000001";
  const studentAId = "b0000000-0000-4000-a000-000000000001";

  let dbTableQueries: { table: string; method: string }[] = [];
  let storageOperations: { bucket: string; method: string; path?: string }[] = [];

  function createTestSupabase() {
    return {
      auth: {
        getUser: async () => ({ data: { user: teacherA } }),
      },
      from: (tableName: string) => ({
        select: () => {
          dbTableQueries.push({ table: tableName, method: "select" });
          return {
            eq: (col: string, val: any) => ({
              eq: (col2: string, val2: any) => ({
                maybeSingle: async () => {
                  if (tableName === "courses") return { data: !courseIsOwned ? null : { id: courseAId, user_id: teacherA.id, name: "Matemáticas" }, error: null };
                  if (tableName === "students") return { data: { id: studentAId, user_id: teacherA.id, course_id: courseAId }, error: null };
                  return { data: null, error: null };
                },
              }),
            }),
          };
        },
        insert: () => {
          dbTableQueries.push({ table: tableName, method: "insert" });
          return { error: null };
        },
        update: () => {
          dbTableQueries.push({ table: tableName, method: "update" });
          return { in: async () => ({ data: null, error: null }) };
        },
        delete: () => {
          dbTableQueries.push({ table: tableName, method: "delete" });
          return { eq: async () => ({ data: null, error: null }) };
        },
      }),
      storage: {
        from: (bucket: string) => ({
          upload: async () => {
            storageOperations.push({ bucket, method: "upload" });
            return { data: null, error: null };
          },
          download: async (path: string) => {
            storageOperations.push({ bucket, method: "download", path });
            return { data: null, error: null };
          },
          remove: async (paths: string[]) => {
            storageOperations.push({ bucket, method: "remove" });
            return { data: null, error: null };
          },
        }),
      },
    };
  }

  beforeEach(() => {
    dbTableQueries = [];
    storageOperations = [];
    capturedGraphInput = null;
    usageCalls = 0;
    mockPipelineResult = null;
    mockPipelineError = null;
    pipelineCalls = 0;
    courseIsOwned = true;
    setGlobalMockSupabase(createTestSupabase);
  });

  it("A. grading with ephemeral text/file succeeds without attachmentId", async () => {
    mockPipelineResult = {
      sanitizedText: "Respuesta sanitizada del estudiante [RUT_REDACTADO]",
      attachmentCount: 1,
      redactedCount: 1,
      detectedCategories: ["RUT"],
      totalInputByteLength: 80,
    };

    const stream = runGradingAgent("thread-s14-a", {
      title: "Evaluación Ephemeral",
      courseId: courseAId,
      studentResponse: "Texto inicial",
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "tarea.png",
        },
      ],
    });

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    expect(capturedGraphInput).not.toBeNull();
    expect(capturedGraphInput.studentResponse).toContain("Respuesta sanitizada");
    expect(usageCalls).toBe(1);
  });

  it("B. grading request does NOT insert into persistent attachment table", async () => {
    mockPipelineResult = {
      sanitizedText: "Texto",
      attachmentCount: 1,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 10,
    };

    const stream = runGradingAgent("thread-s14-b", {
      title: "Evaluación sin persistencia de adjuntos",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "tarea.png",
        },
      ],
    });

    for await (const _ of stream) {}

    const attachmentInserts = dbTableQueries.filter(
      (q) => q.table === "private_grading_attachments" && q.method === "insert"
    );
    expect(attachmentInserts.length).toBe(0);
  });

  it("C. grading request does NOT upload original to Supabase Storage", async () => {
    mockPipelineResult = {
      sanitizedText: "Texto",
      attachmentCount: 1,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 10,
    };

    const stream = runGradingAgent("thread-s14-c", {
      title: "Evaluación sin upload a Storage",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "tarea.png",
        },
      ],
    });

    for await (const _ of stream) {}

    const uploads = storageOperations.filter((s) => s.method === "upload");
    expect(uploads.length).toBe(0);
  });

  it("D. grading does NOT download/reopen original from Storage", async () => {
    mockPipelineResult = {
      sanitizedText: "Texto",
      attachmentCount: 1,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 10,
    };

    const stream = runGradingAgent("thread-s14-d", {
      title: "Evaluación sin descarga de Storage",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "tarea.png",
        },
      ],
    });

    for await (const _ of stream) {}

    const downloads = storageOperations.filter((s) => s.method === "download");
    expect(downloads.length).toBe(0);
  });

  it("E. attachmentId is not required by active action", async () => {
    mockPipelineResult = {
      sanitizedText: "Texto seguro",
      attachmentCount: 0,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 20,
    };

    const stream = runGradingAgent("thread-s14-e", {
      title: "Evaluación de texto puro",
      courseId: courseAId,
      studentResponse: "Respuesta escrita por el profesor en texto directo",
    });

    for await (const _ of stream) {}

    expect(capturedGraphInput).not.toBeNull();
    expect(capturedGraphInput.studentResponse).toContain("Respuesta escrita por el profesor");
  });

  it("F. if obsolete/foreign attachmentId is supplied through a legacy shape, it cannot cause cross-tenant persisted attachment retrieval", async () => {
    const stream = runGradingAgent("thread-s14-f", {
      title: "Legacy shape",
      courseId: courseAId,
      attachmentIds: ["00000000-0000-4000-a000-000000000099"],
    });

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    expect(chunks[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
    // Verify zero queries to private_grading_attachments
    const pgaQueries = dbTableQueries.filter((q) => q.table === "private_grading_attachments");
    expect(pgaQueries.length).toBe(0);
  });

  it("F2. foreign course is rejected before any attachment byte is extracted or usage is consumed", async () => {
    courseIsOwned = false;

    const stream = runGradingAgent("thread-s14-f2", {
      title: "Curso ajeno",
      courseId: courseAId,
      attachments: [{ bytes: new Uint8Array([1, 2, 3]), mimeType: "application/pdf", filename: "ajeno.pdf" }],
    });

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    expect(chunks[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
    expect(pipelineCalls).toBe(0);
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
    expect(storageOperations.length).toBe(0);
  });

  it("G. unsafe/invalid attachment still fails closed", async () => {
    mockPipelineError = new Error("UNSAFE_MAGIC_BYTES");

    const stream = runGradingAgent("thread-s14-g", {
      title: "Unsafe magic bytes",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x00, 0x00, 0x00, 0x00]),
          mimeType: "image/png",
          filename: "bad.png",
        },
      ],
    });

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    expect(chunks[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("H. raw unsanitized attachment does not reach provider boundary", async () => {
    mockPipelineResult = {
      sanitizedText: "Texto con PII redactada: [RUT_REDACTADO], [EMAIL_REDACTADO]",
      attachmentCount: 1,
      redactedCount: 2,
      detectedCategories: ["RUT", "EMAIL"],
      totalInputByteLength: 60,
    };

    const stream = runGradingAgent("thread-s14-h", {
      title: "Prueba de Redacción",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          mimeType: "image/png",
          filename: "raw_file.png",
        },
      ],
    });

    for await (const _ of stream) {}

    expect(capturedGraphInput).not.toBeNull();
    const payloadStr = JSON.stringify(capturedGraphInput);
    expect(payloadStr).not.toContain("raw_file.png");
    expect(payloadStr).not.toContain("base64");
    expect(payloadStr).not.toContain("storage_path");
    expect(capturedGraphInput.studentResponse).toContain("[RUT_REDACTADO]");
  });

  it("I. valid PDF/image/text processing still reaches intended sanitized downstream path", async () => {
    mockPipelineResult = {
      sanitizedText: "Contenido extraído del PDF pedagógico",
      attachmentCount: 1,
      redactedCount: 0,
      detectedCategories: [],
      totalInputByteLength: 120,
    };

    const stream = runGradingAgent("thread-s14-i", {
      title: "Prueba PDF",
      courseId: courseAId,
      attachments: [
        {
          bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
          mimeType: "application/pdf",
          filename: "documento.pdf",
        },
      ],
    });

    for await (const _ of stream) {}

    expect(capturedGraphInput).not.toBeNull();
    expect(capturedGraphInput.studentResponse).toContain("Contenido extraído del PDF pedagógico");
  });

  it("J. historical attachment table existing does not make Product depend on it", async () => {
    // createAttachmentUploadSession and finalizeAttachmentUpload reject immediately
    await expect(
      createAttachmentUploadSession({
        courseId: courseAId,
        declaredMimeType: "image/png",
        sizeBytes: 1024,
      })
    ).rejects.toThrow("El flujo multimodal moderno utiliza adjuntos efímeros (EPHEMERAL) sin persistencia.");

    await expect(
      finalizeAttachmentUpload({ attachmentId: "00000000-0000-4000-a000-000000000001" })
    ).rejects.toThrow("El flujo multimodal moderno utiliza adjuntos efímeros (EPHEMERAL) sin persistencia.");
  });
});
