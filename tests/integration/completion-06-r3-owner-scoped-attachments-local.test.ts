/* eslint-disable @typescript-eslint/no-explicit-any, prefer-const, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";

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
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => getGlobalMockSupabase(),
}));
let mockPipelineResult: any = null;
vi.mock("@/lib/multimodal/private-attachment-pipeline", () => ({
  processPrivateAttachments: async () => mockPipelineResult,
}));

import {
  createAttachmentUploadSession,
  finalizeAttachmentUpload,
  deletePrivateAttachment,
} from "@/app/actions/grading-attachments";
import { runGradingAgent } from "@/app/actions/grading";

const SAFE_ATTACHMENT_ERROR = "No se pudo procesar la sesión del adjunto de forma segura.";

const LOCAL_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const LOCAL_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const LOCAL_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

describe("COMPLETION-06-R3 Owner-Scoped Attachments Local Integration Suite", () => {
  const userA = { id: "11111111-1111-4111-a111-111111111111" };
  const userB = { id: "22222222-2222-4222-a222-222222222222" };

  const courseAId = "c0000000-0000-4000-a000-000000000001";
  const courseBId = "c0000000-0000-4000-a000-000000000002";
  const studentAId = "b0000000-0000-4000-a000-000000000001";
  const evalAId = "e0000000-0000-4000-a000-000000000001";

  let dbAttachments: any[] = [];
  let dbCourses: any[] = [];
  let dbStudents: any[] = [];
  let dbEvaluations: any[] = [];
  let storageObjects: Map<string, Uint8Array> = new Map();
  let currentUser = userA;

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
        else if (tableName === "private_grading_attachments") tableData = dbAttachments;

        const filters: { type: "eq" | "lt" | "in"; col: string; val: any }[] = [];

        const makeBuilder = () => {
          const b: any = {
            select: () => makeBuilder(),
            eq: (col: string, val: any) => {
              filters.push({ type: "eq", col, val });
              return makeBuilder();
            },
            lt: (col: string, val: any) => {
              filters.push({ type: "lt", col, val });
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
                  if (f.type === "lt") return new Date(item[f.col]).getTime() < new Date(f.val).getTime();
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
                  if (f.type === "lt") return new Date(item[f.col]).getTime() < new Date(f.val).getTime();
                  if (f.type === "in") return Array.isArray(f.val) && f.val.includes(item[f.col]);
                  return true;
                });
              });
              return resolve({ data: res, error: null });
            },
            insert: async (row: any) => {
              dbAttachments.push({ ...row });
              return { error: null };
            },
            update: (patch: any) => {
              const upBuilder: any = {
                eq: (col: string, val: any) => {
                  filters.push({ type: "eq", col, val });
                  return upBuilder;
                },
                in: (col: string, val: any[]) => {
                  filters.push({ type: "in", col, val });
                  return upBuilder;
                },
                then: (resolve: any) => {
                  for (const a of dbAttachments) {
                    const match = filters.every((f) => {
                      if (f.type === "eq") return a[f.col] === f.val;
                      if (f.type === "in") return Array.isArray(f.val) && f.val.includes(a[f.col]);
                      return true;
                    });
                    if (match) {
                      Object.assign(a, patch);
                    }
                  }
                  return resolve({ error: null });
                },
              };
              return upBuilder;
            },
            delete: () => {
              const delBuilder: any = {
                eq: (col: string, val: any) => {
                  filters.push({ type: "eq", col, val });
                  return delBuilder;
                },
                then: (resolve: any) => {
                  dbAttachments = dbAttachments.filter((a) => {
                    return !filters.every((f) => f.type === "eq" && a[f.col] === f.val);
                  });
                  return resolve({ error: null });
                },
              };
              return delBuilder;
            },
          };
          return b;
        };

        return makeBuilder();
      },
      storage: {
        from: (bucket: string) => ({
          createSignedUploadUrl: async (path: string) => ({
            data: {
              signedUrl: `https://storage.local/${bucket}/${path}?token=mock`,
              token: "mock-token",
              path,
            },
            error: null,
          }),
          download: async (path: string) => {
            const buf = storageObjects.get(path);
            if (!buf) return { data: null, error: new Error("Not found") };
            return {
              data: {
                arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
              },
              error: null,
            };
          },
          remove: async (paths: string[]) => {
            for (const p of paths) {
              storageObjects.delete(p);
            }
            return { data: null, error: null };
          },
        }),
      },
    };
  }

  beforeEach(() => {
    setGlobalMockSupabase(createMockSupabase);
    currentUser = userA;
    dbAttachments = [];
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
    storageObjects.clear();
  });

  it("1. Usuario A crea sesión de carga exitosamente para su propio curso", async () => {
    const session = await createAttachmentUploadSession({
      courseId: courseAId,
      studentId: studentAId,
      evaluationId: evalAId,
      declaredMimeType: "image/png",
      sizeBytes: 1024,
    });

    expect(session.attachmentId).toBeDefined();
    expect(session.signedUrl).toContain(userA.id);
    expect(dbAttachments.length).toBe(1);
    expect(dbAttachments[0].user_id).toBe(userA.id);
    expect(dbAttachments[0].status).toBe("pending_upload");
  });

  it("2. Usuario B no puede leer, actualizar ni borrar la fila de adjunto de A", async () => {
    const session = await createAttachmentUploadSession({
      courseId: courseAId,
      declaredMimeType: "image/png",
      sizeBytes: 1024,
    });

    // Switch to User B
    currentUser = userB;

    await expect(finalizeAttachmentUpload({ attachmentId: session.attachmentId })).rejects.toThrow(
      SAFE_ATTACHMENT_ERROR,
    );

    await deletePrivateAttachment({ attachmentId: session.attachmentId });
    // Row must still exist for User A
    expect(dbAttachments.find((a) => a.id === session.attachmentId)).toBeDefined();
  });

  it("3. Usuario B no puede procesar el attachmentId de Usuario A en runGradingAgent", async () => {
    const session = await createAttachmentUploadSession({
      courseId: courseAId,
      declaredMimeType: "image/png",
      sizeBytes: 1024,
    });

    // Switch to User B
    currentUser = userB;

    const stream = runGradingAgent("thread-b-cross", {
      title: "Intento cross tenant",
      attachmentIds: [session.attachmentId],
    });

    const results: any[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results[0].error).toBe("No pudimos procesar los adjuntos de forma segura.");
  });

  it("4. Usuario A no puede asociar estudiante de otro curso u otra propiedad", async () => {
    // Attempting to attach Course B to User A's session fails
    await expect(
      createAttachmentUploadSession({
        courseId: courseBId,
        declaredMimeType: "image/png",
        sizeBytes: 1024,
      }),
    ).rejects.toThrow(SAFE_ATTACHMENT_ERROR);
  });

  it("5. attachmentId inexistente o expirado falla antes de descarga", async () => {
    await expect(
      finalizeAttachmentUpload({ attachmentId: "00000000-0000-4000-a000-000000000000" }),
    ).rejects.toThrow(SAFE_ATTACHMENT_ERROR);
  });

  it("6. validación de magic bytes rechaza archivo con formato engañoso", async () => {
    const session = await createAttachmentUploadSession({
      courseId: courseAId,
      declaredMimeType: "image/png",
      sizeBytes: 100,
    });

    // Put fake text bytes instead of PNG header
    const fakeBytes = new TextEncoder().encode("ESTO NO ES UN PNG VALIDO");
    storageObjects.set(dbAttachments[0].storage_path, fakeBytes);

    await expect(finalizeAttachmentUpload({ attachmentId: session.attachmentId })).rejects.toThrow(
      "Los bytes del archivo no coinciden con un formato permitido.",
    );

    expect(dbAttachments[0].status).toBe("failed");
  });

  it("7. procesamiento exitoso elimina el objeto de Storage inmediatamente", async () => {
    const session = await createAttachmentUploadSession({
      courseId: courseAId,
      studentId: studentAId,
      declaredMimeType: "image/png",
      sizeBytes: 100,
    });

    // Valid PNG magic bytes header
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    storageObjects.set(dbAttachments[0].storage_path, pngHeader);

    await finalizeAttachmentUpload({ attachmentId: session.attachmentId });
    expect(dbAttachments[0].status).toBe("uploaded");

    mockPipelineResult = {
      sanitizedText: "Texto extraído y redactado [RUT_REDACTADO]",
      attachmentCount: 1,
      redactedCount: 1,
      detectedCategories: ["RUT"],
      totalInputByteLength: 100,
    };

    const stream = runGradingAgent("thread-clean", {
      title: "Evaluación Limpia",
      courseId: courseAId,
      studentId: studentAId,
      attachmentIds: [session.attachmentId],
    });

    for await (const chunk of stream) {}

    expect(dbAttachments[0].status).toBe("processed");
    // Object MUST be removed from storage
    expect(storageObjects.has(dbAttachments[0].storage_path)).toBe(false);
  });

  it("8. smoke administrativo opcional: verifica existencia y privacidad del bucket y tabla locales", async () => {
    // DOCUMENTATION FLAGS - REQUIRED BY PROMPT 199:
    // THIS_TEST_DOES_NOT_PROVE_RLS=True
    // SERVICE_ROLE_BYPASSES_RLS=True
    if (!LOCAL_SERVICE_KEY) return;
    const adminSupabase = createSupabaseJsClient(LOCAL_SUPABASE_URL, LOCAL_SERVICE_KEY);
    
    // Test table and bucket existence directly using admin client
    const { data: bucketData } = await adminSupabase.storage.getBucket("grading-private-attachments");
    expect(bucketData).toBeDefined();
    expect(bucketData?.public).toBe(false);

    // Verify raw SQL schema query on private_grading_attachments
    const { data: rows } = await adminSupabase.from("private_grading_attachments").select("*").limit(5);
    expect(Array.isArray(rows)).toBe(true);
  });
});
