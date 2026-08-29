import { describe, expect, it, vi, beforeEach } from "vitest";
import { createSyntheticTextPdf } from "../helpers/synthetic-pdf-fixtures";

// 1. External IO Mocking Seams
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
    userId: "user-owner-130",
    user: { id: "user-owner-130" },
  }),
  isLegalAcceptanceRequiredError: () => false,
}));

let usageCalls = 0;
vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: { execute: () => Promise<unknown> }) => {
    usageCalls++;
    return { result: await i.execute() };
  },
}));

let capturedSdkArguments: Array<{
  model: string;
  contents: Array<{ role: string; parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }>;
  config?: unknown;
}> = [];

// 2. Preferred Terminal Provider SDK Transport Mock (keeps runAiGateway 100% real)
vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class MockGoogleGenAI {
      models = {
        generateContent: vi.fn(async (arg: {
          model: string;
          contents: Array<{ role: string; parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }>;
          config?: unknown;
        }) => {
          capturedSdkArguments.push(arg);
          return {
            text: JSON.stringify({
              suggested_grade: "6.5",
              justification: "El estudiante demostró buen entendimiento del texto.",
              strengths: ["Identifica ideas principales", "Estructura clara"],
              improvements: ["Profundizar en la conclusión"],
              feedback_for_student: "Excelente trabajo en la evaluación.",
              status: "BIEN",
              feedback: "Aprobado con distinción",
            }),
          };
        }),
      };
    },
  };
});

let mockSupabaseCourses: Array<{ id: string; user_id: string; name: string }> = [];
let mockSupabaseStudents: Array<{ id: string; user_id?: string; course_id: string; first_name: string; last_name: string }> = [];
let currentAuthUser = { id: "user-owner-130" };

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: currentAuthUser } }),
    },
    from: (tableName: string) => {
      const filters: Array<{ col: string; val: unknown }> = [];
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters.push({ col, val });
          return builder;
        },
        in: (col: string, val: unknown[]) => {
          filters.push({ col, val });
          return builder;
        },
        maybeSingle: async () => {
          let list: Record<string, unknown>[] = [];
          if (tableName === "courses") list = mockSupabaseCourses;
          else if (tableName === "students") list = mockSupabaseStudents;

          const matched = list.filter((item: Record<string, unknown>) =>
            filters.every((f) => {
              if (Array.isArray(f.val)) return f.val.includes(item[f.col]);
              return item[f.col] === f.val;
            })
          );
          return { data: matched[0] || null, error: null };
        },
        then: (resolve: (res: { data: unknown[]; error: null }) => void) => {
          let list: Record<string, unknown>[] = [];
          if (tableName === "courses") list = mockSupabaseCourses;
          else if (tableName === "students") list = mockSupabaseStudents;

          const matched = list.filter((item: Record<string, unknown>) =>
            filters.every((f) => {
              if (Array.isArray(f.val)) return f.val.includes(item[f.col]);
              return item[f.col] === f.val;
            })
          );
          resolve({ data: matched, error: null });
        },
      };
      return builder;
    },
  }),
}));

import { runGradingAgent } from "@/app/actions/grading";

// Normalized key helper
export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[_\-\s]/g, "");
}

// Complete recursive terminal payload inspector with separate structural counters
export function collectTerminalForbiddenFindings(payload: unknown): {
  rawBinaryCount: number;
  base64Count: number;
  signedUrlCount: number;
  attachmentIdCount: number;
  storageMetadataCount: number;
  originalFilenameCount: number;
  internalIdentityMetadataCount: number;
  rawPiiSentinelsFound: string[];
} {
  let rawBinaryCount = 0;
  let base64Count = 0;
  let signedUrlCount = 0;
  let attachmentIdCount = 0;
  let storageMetadataCount = 0;
  let originalFilenameCount = 0;
  let internalIdentityMetadataCount = 0;
  const rawPiiSentinelsFound: string[] = [];

  const rawBinaryKeys = new Set(["bytes", "byte", "buffer", "rawbytes", "arraybuffer", "uint8array"]);
  const base64Keys = new Set(["base64", "dataurl"]);
  const attachmentIdKeys = new Set(["attachmentid", "attachmentids"]);
  const signedUrlKeys = new Set(["signedurl", "storageurl", "uploadurl", "downloadurl"]);
  const storageMetadataKeys = new Set(["storagepath", "bucket", "objectkey", "storagekey"]);
  const originalFilenameKeys = new Set(["filename", "originalfilename"]);
  const internalIdentityKeys = new Set(["studentid", "userid", "courseid", "evaluationid"]);

  const piiSentinels = [
    "12.345.678-5",
    "s13.private@example.invalid",
    "+56 9 8765 4321",
    "+56987654321",
    "Av. Privada 1234",
    "12/09/2012",
    "Valentina Muñoz",
    "Diego Morales Roster",
  ];

  function inspect(obj: unknown, depth = 0): void {
    if (depth > 20 || obj === null || obj === undefined) return;

    if (Buffer.isBuffer(obj) || obj instanceof Uint8Array || obj instanceof ArrayBuffer) {
      rawBinaryCount++;
      return;
    }

    if (typeof obj === "string") {
      if (/data:(image|application)\/[a-z]+;base64,/i.test(obj) || /\b[A-Za-z0-9+/]{100,}={0,2}\b/.test(obj)) {
        base64Count++;
      }
      if (/storage\/v1\/object\/sign/i.test(obj) || /https?:\/\/.*token=S13/i.test(obj)) {
        signedUrlCount++;
      }
      if (/S13_PRIVATE_ORIGINAL_FILENAME/i.test(obj)) {
        originalFilenameCount++;
      }
      for (const sentinel of piiSentinels) {
        if (obj.includes(sentinel)) {
          rawPiiSentinelsFound.push(sentinel);
        }
      }
      return;
    }

    if (typeof obj === "object") {
      for (const [key, value] of Object.entries(obj)) {
        const norm = normalizeKey(key);

        if (rawBinaryKeys.has(norm)) rawBinaryCount++;
        if (base64Keys.has(norm)) base64Count++;
        if (attachmentIdKeys.has(norm)) attachmentIdCount++;
        if (signedUrlKeys.has(norm)) signedUrlCount++;
        if (storageMetadataKeys.has(norm)) storageMetadataCount++;
        if (originalFilenameKeys.has(norm)) originalFilenameCount++;
        if (internalIdentityKeys.has(norm)) internalIdentityMetadataCount++;

        inspect(value, depth + 1);
      }
    }
  }

  inspect(payload);
  return {
    rawBinaryCount,
    base64Count,
    signedUrlCount,
    attachmentIdCount,
    storageMetadataCount,
    originalFilenameCount,
    internalIdentityMetadataCount,
    rawPiiSentinelsFound,
  };
}

describe("GATE 2 / S13: Terminal Provider Payload Verification Suite", () => {
  beforeEach(() => {
    usageCalls = 0;
    capturedSdkArguments = [];
    currentAuthUser = { id: "user-owner-130" };
    mockSupabaseCourses = [
      { id: "c0000000-0000-4000-a000-000000000130", user_id: "user-owner-130", name: "6° Básico B" },
    ];
    mockSupabaseStudents = [
      {
        id: "s0000000-0000-4000-a000-000000000130",
        user_id: "user-owner-130",
        course_id: "c0000000-0000-4000-a000-000000000130",
        first_name: "Diego",
        last_name: "Morales Roster",
      },
    ];
  });

  describe("Positive Controls for Terminal Walker & Base64 Detector", () => {
    it("Positive control: terminal walker detects all forbidden key variants and values", () => {
      const positiveControlObject = {
        attachmentId: "att-123",
        attachment_id: "att-456",
        attachmentIds: ["att-789"],
        attachment_ids: ["att-000"],
        signedUrl: "https://storage.example.com/storage/v1/object/sign/doc.pdf?token=S13",
        signed_url: "https://storage.example.com/download",
        storageUrl: "https://storage.example.com",
        storage_url: "https://storage.example.com",
        uploadUrl: "https://storage.example.com/upload",
        downloadUrl: "https://storage.example.com/download",
        storagePath: "/user/private/doc.pdf",
        storage_path: "/user/private/doc.pdf",
        bucket: "private-evaluations",
        objectKey: "private/doc.pdf",
        object_key: "private/doc.pdf",
        storageKey: "key-123",
        originalFilename: "S13_PRIVATE_ORIGINAL_FILENAME_EXAMEN.pdf",
        original_filename: "S13_PRIVATE_ORIGINAL_FILENAME_EXAMEN.pdf",
        filename: "test.pdf",
        userId: "u-123",
        user_id: "u-456",
        studentId: "s-123",
        student_id: "s-456",
        courseId: "c-123",
        course_id: "c-456",
        evaluationId: "e-123",
        evaluation_id: "e-456",
        bytes: new Uint8Array([1, 2, 3]),
        buffer: Buffer.from("test"),
      };

      const findings = collectTerminalForbiddenFindings(positiveControlObject);

      expect(findings.attachmentIdCount).toBeGreaterThanOrEqual(4);
      expect(findings.signedUrlCount).toBeGreaterThanOrEqual(6);
      expect(findings.storageMetadataCount).toBeGreaterThanOrEqual(6);
      expect(findings.originalFilenameCount).toBeGreaterThanOrEqual(4);
      expect(findings.internalIdentityMetadataCount).toBeGreaterThanOrEqual(8);
      expect(findings.rawBinaryCount).toBeGreaterThanOrEqual(4); // 2 keys + 2 binary instances
    });

    it("Positive control: Base64 detector identifies data URLs and Base64 payloads", () => {
      const base64ControlObject = {
        dataUrlField: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        longBase64Field: "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODkrL1FBQkNERUZHSElKS0xNTk9QUVJTVFVWV1hZWg==",
        nested: {
          base64: "123",
          dataUrl: "456",
        },
      };

      const findings = collectTerminalForbiddenFindings(base64ControlObject);
      expect(findings.base64Count).toBeGreaterThanOrEqual(4); // 2 values + 2 keys
    });
  });

  describe("Focal End-to-End Terminal Provider Payload Verification", () => {
    it("1. Terminal Provider Payload: end-to-end action executes full chain and captures terminal SDK payload with 0 raw attachment artifacts and 0 raw PII", async () => {
      // 1. Synthetic PDF bytes explicitly constructed with deterministic benign text
      const rawPdfBytes = createSyntheticTextPdf();

      // 2. Full student response with all 6 required PII sentinels + roster real name at origin
      const studentInputText =
        "El estudiante Valentina Muñoz (también conocido en clase como Diego Morales Roster), RUT 12.345.678-5, email s13.private@example.invalid, teléfono +56 9 8765 4321, domicilio Av. Privada 1234 y Fecha de nacimiento: 12/09/2012 respondió la prueba.";

      // Explicit origin assertions: verify all sentinels physically exist before execution
      expect(studentInputText).toContain("Valentina Muñoz");
      expect(studentInputText).toContain("Diego Morales Roster");
      expect(studentInputText).toContain("12.345.678-5");
      expect(studentInputText).toContain("s13.private@example.invalid");
      expect(studentInputText).toContain("+56 9 8765 4321");
      expect(studentInputText).toContain("Av. Privada 1234");
      expect(studentInputText).toContain("12/09/2012");
      expect(rawPdfBytes.length).toBeGreaterThan(0);

      const stream = runGradingAgent("thread-s13-terminal-proof", {
        title: "Evaluación de Historia y Geografía",
        courseId: "c0000000-0000-4000-a000-000000000130",
        studentResponse: studentInputText,
        attachments: [
          {
            bytes: rawPdfBytes,
            mimeType: "application/pdf",
            filename: "S13_PRIVATE_ORIGINAL_FILENAME_EXAMEN.pdf",
          },
        ],
      });

      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }

      // 3. Verify complete chain execution
      expect(usageCalls).toBeGreaterThan(0);
      expect(capturedSdkArguments.length).toBeGreaterThan(0);

      const terminalPayload = capturedSdkArguments[0];
      expect(terminalPayload).toBeDefined();
      expect(terminalPayload.model).toBe("gemini-3.6-flash");

      // 4. Perform deep recursive inspection of the terminal SDK argument
      const findings = collectTerminalForbiddenFindings(terminalPayload);

      expect(findings.rawBinaryCount).toBe(0);
      expect(findings.base64Count).toBe(0);
      expect(findings.signedUrlCount).toBe(0);
      expect(findings.attachmentIdCount).toBe(0);
      expect(findings.storageMetadataCount).toBe(0);
      expect(findings.originalFilenameCount).toBe(0);
      expect(findings.internalIdentityMetadataCount).toBe(0);
      expect(findings.rawPiiSentinelsFound).toEqual([]);

      // 5. Verify that safe extracted text and safe alias arrived at the terminal SDK payload
      const terminalText = terminalPayload.contents
        .flatMap((c) => c.parts.map((p) => p.text || ""))
        .join("\n");

      // Safe content survival
      expect(terminalText).toContain("INSTRUCCIONES DE SEGURIDAD APLICADAS");
      expect(terminalText).toContain("Examen de Historia 1810"); // Safe text originating directly from PDF bytes
      expect(terminalText).toContain("Estudiante Curso-001"); // Safe roster alias derived by S04 machinery

      // Redacted PII markers
      expect(terminalText).toContain("[RUT_REDACTADO]");
      expect(terminalText).toContain("[EMAIL_REDACTADO]");
      expect(terminalText).toContain("[TELEFONO_REDACTADO]");
      expect(terminalText).toContain("[DIRECCION_REDACTADA]");
      expect(terminalText).toContain("[FECHA_NACIMIENTO_REDACTADA]");

      // Strict raw absence assertions at terminal SDK
      expect(terminalText).not.toContain("12.345.678-5");
      expect(terminalText).not.toContain("s13.private@example.invalid");
      expect(terminalText).not.toContain("+56 9 8765 4321");
      expect(terminalText).not.toContain("+56987654321");
      expect(terminalText).not.toContain("Av. Privada 1234");
      expect(terminalText).not.toContain("12/09/2012");
      expect(terminalText).not.toContain("Valentina Muñoz");
      expect(terminalText).not.toContain("Diego Morales Roster");
      expect(terminalText).not.toContain("S13_PRIVATE_ORIGINAL_FILENAME");
    });

    it("2. Cross-Tenant Rejection: foreign course owner blocks execution before Usage, Graph, Gateway, and Provider SDK", async () => {
      currentAuthUser = { id: "user-attacker-999" }; // Foreign user who does not own the course

      const rawPdfBytes = createSyntheticTextPdf();

      const stream = runGradingAgent("thread-s13-cross-tenant-proof", {
        title: "Evaluación Cross-Tenant",
        courseId: "c0000000-0000-4000-a000-000000000130",
        studentResponse: "Texto de prueba",
        attachments: [
          {
            bytes: rawPdfBytes,
            mimeType: "application/pdf",
            filename: "S13_PRIVATE_ORIGINAL_FILENAME_ATTACK.pdf",
          },
        ],
      });

      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }

      // Must yield safe error and abort completely
      expect(chunks.some((c) => c.error === "No pudimos procesar los adjuntos de forma segura.")).toBe(true);
      expect(usageCalls).toBe(0);
      expect(capturedSdkArguments.length).toBe(0);
    });
  });
});
