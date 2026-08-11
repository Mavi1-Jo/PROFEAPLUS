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
    userId: "user-owner-111",
    user: { id: "user-owner-111" },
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
      yield { evaluator: { draftEvaluation: { suggested_grade: "6.5", feedback_for_student: "Excelente trabajo" } } };
    },
  }),
}));

vi.mock("@/lib/multimodal/image-ocr-extractor", async (importOriginal) => {
  const mod: any = await importOriginal();
  return {
    ...mod,
    extractTextFromPrivateImage: async (input: any) => {
      const textStr = new TextDecoder().decode(input.bytes);
      if (textStr.includes("LOW_CONFIDENCE")) {
        return { text: "Texto de baja calidad", confidence: 20.0, detectedMime: "image/png", byteLength: input.bytes.length, width: 100, height: 100 };
      }
      return { text: "Respuesta escrita por el estudiante en la evaluación", confidence: 95.0, detectedMime: "image/png", byteLength: input.bytes.length, width: 800, height: 600 };
    },
  };
});

vi.mock("@/lib/multimodal/scanned-pdf-ocr-extractor", async (importOriginal) => {
  const mod: any = await importOriginal();
  return {
    ...mod,
    extractTextFromScannedPdf: async (input: any) => {
      const textStr = new TextDecoder().decode(input.bytes);
      if (textStr.includes("LOW_CONFIDENCE")) {
        return { text: "PDF ilegible", confidence: 15.0, pageCount: 1, byteLength: input.bytes.length };
      }
      return { text: "Texto extraído del PDF escaneado", confidence: 90.0, pageCount: 1, byteLength: input.bytes.length };
    },
  };
});

import { runGradingAgent } from "@/app/actions/grading";

describe("Stage 02 Recertification Integration Suite (S11-S14)", () => {
  const userA = { id: "user-owner-111" };
  const userB = { id: "user-other-222" };

  const courseAId = "11111111-1111-4111-8111-111111111111";
  const courseBId = "22222222-2222-4222-8222-222222222222";
  const studentAId = "33333333-3333-4333-8333-333333333333";
  const evalAId = "44444444-4444-4444-8444-444444444444";

  let currentUser = userA;
  let dbCourses: any[] = [];
  let dbStudents: any[] = [];
  let dbEvaluations: any[] = [];
  let dbAttachmentsInserted = 0;
  let storageObjectsUploaded = 0;

  function createMockSupabase() {
    return {
      auth: {
        getUser: async () => ({ data: { user: currentUser } }),
      },
      from: (tableName: string) => {
        let tableData: any[] = [];
        if (tableName === "courses") tableData = dbCourses;
        else if (tableName === "students") tableData = dbStudents;
        else if (tableName === "evaluations") tableData = dbEvaluations;

        const filters: { type: "eq" | "in"; col: string; val: any }[] = [];

        const makeBuilder = () => {
          const b: any = {
            select: () => makeBuilder(),
            eq: (col: string, val: any) => {
              filters.push({ type: "eq", col, val });
              return makeBuilder();
            },
            in: (col: string, val: any[]) => {
              filters.push({ type: "in", col, val });
              return makeBuilder();
            },
            maybeSingle: async () => {
              const res = tableData.filter((item) => {
                return filters.every((f) => {
                  if (f.type === "eq") return item[f.col] === f.val;
                  if (f.type === "in") return Array.isArray(f.val) && f.val.includes(item[f.col]);
                  return true;
                });
              });
              return { data: res[0] || null, error: null };
            },
            then: (resolve: any) => {
              const res = tableData.filter((item) => {
                return filters.every((f) => {
                  if (f.type === "eq") return item[f.col] === f.val;
                  if (f.type === "in") return Array.isArray(f.val) && f.val.includes(item[f.col]);
                  return true;
                });
              });
              return resolve({ data: res, error: null });
            },
            insert: async (row: any) => {
              if (tableName === "private_grading_attachments") dbAttachmentsInserted++;
              return { error: null };
            },
          };
          return b;
        };
        return makeBuilder();
      },
      storage: {
        from: () => ({
          createSignedUploadUrl: async () => {
            storageObjectsUploaded++;
            return { data: { signedUrl: "http://mock" }, error: null };
          },
        }),
      },
    };
  }

  beforeEach(() => {
    currentUser = userA;
    capturedGraphInput = null;
    usageCalls = 0;
    dbAttachmentsInserted = 0;
    storageObjectsUploaded = 0;

    dbCourses = [
      { id: courseAId, user_id: userA.id, name: "4° Básico A" },
      { id: courseBId, user_id: userB.id, name: "8° Básico B" },
    ];
    dbStudents = [
      { id: studentAId, user_id: userA.id, course_id: courseAId, first_name: "Juan", last_name: "Pérez" },
    ];
    dbEvaluations = [
      { id: evalAId, user_id: userA.id, course_id: courseAId, title: "Prueba Lenguaje" },
    ];

    setGlobalMockSupabase(createMockSupabase);
  });

  it("A. Owner happy-path: adjunto efímero con propietario y contexto válidos se procesa exitosamente", async () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

    const stream = runGradingAgent("thread-happy-path", {
      title: "Evaluación Efímera Válida",
      courseId: courseAId,
      studentId: studentAId,
      evaluationId: evalAId,
      studentResponse: "Respuesta escrita por el estudiante en aula",
      attachments: [{ bytes: pngHeader, mimeType: "image/png", filename: "prueba.png" }],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results.some((r) => r.status === "streaming" || r.status === "completed")).toBe(true);
    expect(usageCalls).toBe(1);
    expect(capturedGraphInput).not.toBeNull();
  });

  it("B. Cross-tenant: usuario sin propiedad sobre el curso falla cerrado antes de procesar bytes o llamar a Usage", async () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    currentUser = userB; // Cross-tenant user

    const stream = runGradingAgent("thread-cross-tenant", {
      title: "Intento Cross-Tenant",
      courseId: courseAId, // Course belongs to userA, not userB
      studentResponse: "Respuesta de prueba cross tenant",
      attachments: [{ bytes: pngHeader, mimeType: "image/png" }],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("C. Relación inválida: el docente posee el curso pero la relación estudiante/evaluación es inconsistente", async () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const stream = runGradingAgent("thread-invalid-relation", {
      title: "Relación Inconsistente",
      courseId: courseAId,
      studentId: "99999999-9999-4999-8999-999999999999", // Student does not belong to courseA
      studentResponse: "Respuesta con estudiante invalido",
      attachments: [{ bytes: pngHeader, mimeType: "image/png" }],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("D. Imagen con baja confianza OCR falla cerrado (usage=0, provider=0)", async () => {
    // Fake image bytes that fail OCR confidence
    const badImageBytes = new TextEncoder().encode("LOW_CONFIDENCE_IMAGE_BYTES");

    const stream = runGradingAgent("thread-low-confidence-img", {
      title: "Prueba Imagen Confianza Baja",
      courseId: courseAId,
      studentResponse: "Respuesta para prueba imagen de baja confianza",
      attachments: [{ bytes: badImageBytes, mimeType: "image/png" }],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results[0].error).toBeDefined();
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("E. PDF escaneado con baja confianza OCR falla cerrado", async () => {
    const badPdfBytes = new TextEncoder().encode("LOW_CONFIDENCE_PDF_BYTES");

    const stream = runGradingAgent("thread-low-confidence-pdf", {
      title: "Prueba PDF Escaneado Confianza Baja",
      courseId: courseAId,
      studentResponse: "Respuesta para prueba PDF de baja confianza",
      attachments: [{ bytes: badPdfBytes, mimeType: "application/pdf" }],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results[0].error).toBeDefined();
    expect(usageCalls).toBe(0);
    expect(capturedGraphInput).toBeNull();
  });

  it("G. Terminal Provider Payload: verifica que la entrada terminal no contenga raw bytes, base64, attachmentId ni PII", async () => {
    const stream = runGradingAgent("thread-terminal-boundary", {
      title: "Prueba Boundary Terminal",
      courseId: courseAId,
      studentResponse: "Respuesta de estudiante con RUT 12.345.678-9",
    });

    for await (const _ of stream) {}

    expect(capturedGraphInput).not.toBeNull();
    const payloadStr = JSON.stringify(capturedGraphInput);

    expect(payloadStr).not.toContain("12.345.678-9");
    expect(payloadStr).not.toContain("base64");
    expect(payloadStr).not.toContain("attachmentId");
    expect(payloadStr).not.toContain("signedUrl");
    expect(capturedGraphInput.studentResponse).toContain("INSTRUCCIONES DE SEGURIDAD APLICADAS");
  });

  it("H. Modelo EPHEMERAL: demuestra 0 inserciones en DB y 0 cargas a Storage", async () => {
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const stream = runGradingAgent("thread-ephemeral-model", {
      title: "Demostración Modelo Efímero",
      courseId: courseAId,
      attachments: [{ bytes: pngHeader, mimeType: "image/png" }],
    });

    for await (const _ of stream) {}

    expect(dbAttachmentsInserted).toBe(0);
    expect(storageObjectsUploaded).toBe(0);
  });
});
