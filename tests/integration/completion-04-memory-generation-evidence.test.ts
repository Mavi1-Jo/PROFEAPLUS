/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  generateStudentMemory,
  filterMemoryEligibleEvidence,
  __setMemoryDeps,
  StudentHistoryEvent,
} from "@/app/actions/memory";

describe("C04-R2: Memoria IA basada en evidencia elegible (Focal Suite)", () => {
  const validStudentId = "11111111-1111-4111-a111-111111111111";
  const validCourseId = "22222222-2222-4222-a222-222222222222";
  const mockUserId = "user-teacher-owner";

  let usageCalls: unknown[] = [];
  let gatewayCalls: unknown[] = [];
  let historyCalls: string[] = [];

  beforeEach(() => {
    usageCalls = [];
    gatewayCalls = [];
    historyCalls = [];

    const mockEvents: StudentHistoryEvent[] = [
      {
        id: "msg-1",
        type: "message",
        sourceId: "src-msg-1",
        occurredAt: "2026-07-20T10:00:00Z",
        title: "Comunicación Apoderado",
        summary: "Mensaje de avance",
        status: "sent",
      },
      {
        id: "rep-1",
        type: "report",
        sourceId: "src-rep-1",
        occurredAt: "2026-07-21T10:00:00Z",
        title: "Informe Diagnóstico Aprobado",
        summary: "Informe general",
        status: "approved",
      },
      {
        id: "rep-2",
        type: "report",
        sourceId: "src-rep-2",
        occurredAt: "2026-07-22T10:00:00Z",
        title: "Informe Borrador",
        summary: "Borrador de informe",
        status: "draft",
      },
      {
        id: "rep-3",
        type: "report",
        sourceId: "src-rep-3",
        occurredAt: "2026-07-22T12:00:00Z",
        title: "Informe Archivados",
        summary: "Informe archivado",
        status: "archived" as any,
      },
      {
        id: "eval-1",
        type: "assessment",
        sourceId: "src-eval-1",
        evaluationId: "eval-uuid-1",
        occurredAt: "2026-07-23T10:00:00Z",
        title: "Evaluación 1 Publicada",
        summary: "Nota publicada",
        status: "published",
        gradeNumeric: 6.5,
      },
      {
        id: "eval-2",
        type: "assessment",
        sourceId: "src-eval-2",
        evaluationId: "eval-uuid-2",
        occurredAt: "2026-07-24T10:00:00Z",
        title: "Evaluación 2 Corrección Aprobada",
        summary: "Corrección aprobada",
        status: "approved",
        gradeNumeric: 5.8,
      },
      {
        id: "eval-3",
        type: "assessment",
        sourceId: "src-eval-3",
        evaluationId: "eval-uuid-3",
        occurredAt: "2026-07-25T10:00:00Z",
        title: "Evaluación 3 Entrega Registrada",
        summary: "Entrega registrada",
        status: "submitted",
      },
      {
        id: "eval-4",
        type: "assessment",
        sourceId: "src-eval-4",
        evaluationId: "eval-uuid-4",
        occurredAt: "2026-07-25T12:00:00Z",
        title: "Evaluación 4 Borrador No Aprobado",
        summary: "Corrección borrador",
        status: "draft",
      },
    ];

    __setMemoryDeps({
      requireCurrentLegalAcceptance: async () => ({ userId: mockUserId, user: { id: mockUserId } as any }),
      createClient: async () =>
        ({
          auth: {
            getUser: async () => ({ data: { user: { id: mockUserId } } }),
          },
          from: (table: string) => ({
            select: () => ({
              eq: (field: string, val: string) => ({
                single: async () => {
                  if (table === "courses") return { data: { name: "Matemáticas", level: "1A" } };
                  if (table === "students") return { data: { first_name: "Ana", last_name: "García", notes: "Atenta" } };
                  if (table === "style_profiles") return { data: { style_summary: { tone: "empático" } } };
                  return { data: null };
                },
                eq: () => ({
                  single: async () => ({ data: { first_name: "Ana", last_name: "García", notes: "Atenta" } }),
                  eq: () => ({
                    single: async () => ({ data: { first_name: "Ana", last_name: "García", notes: "Atenta" } }),
                  }),
                }),
              }),
            }),
          }),
        } as any),
      getStudentHistory: async (studentId: string) => {
        historyCalls.push(studentId);
        return { success: true, events: mockEvents } as any;
      },
      listStudentMemories: async () => {
        return { ok: true, data: [] };
      },
      runWithProfeaUsage: async (params: any) => {
        usageCalls.push(params);
        return await params.execute();
      },
      runAiGateway: async (params: any) => {
        gatewayCalls.push(params);
        return {
          result: {
            text: JSON.stringify({
              strengths: ["Participación activa"],
              improvements: ["Atención a detalles en cálculos"],
              evolution: "Ana ha mostrado un progreso constante durante el periodo.",
              action_plan: "Reforzar ejercicios con tutorías pares.",
            }),
          },
        } as any;
      },
      saveStudentMemory: async (_studentId: string, _content: any, _sourceRefs?: any) => {
        return { success: true, id: "draft-mock-id" };
      },
      buildMemoryAiSafeContext: (params: any) => {
        return {
          safePromptContext: `DATOS ANONIMIZADOS:\nEVIDENCIA: ${JSON.stringify(params.history)}\nINSTRUCCIONES DE SEGURIDAD:\n1. No diagnostiques clínicamente.\n2. Separa hechos e inferencias.\n3. Lenguaje de incertidumbre si la evidencia es limitada.`,
          alias: "Estudiante Alias",
          safetyCheck: { level: "green", findings: [], shouldBlock: false, sanitizedText: params.studentNotes } as any,
        };
      },
    });
  });

  it("1. generateStudentMemory ignora el parámetro history del cliente y carga getStudentHistory en servidor", async () => {
    const fakeClientHistory = { fakeKey: "clientMaliciousData" };
    await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId }, undefined, fakeClientHistory);

    expect(historyCalls).toHaveLength(1);
    expect(historyCalls[0]).toBe(validStudentId);
  });

  it("2. sólo se procesa evidencia del studentId solicitado y docente autenticado", async () => {
    __setMemoryDeps({
      getStudentHistory: async (studentId: string) => {
        historyCalls.push(studentId);
        if (studentId !== validStudentId) {
          return { success: false, error: "No se encontró el estudiante." } as any;
        }
        return {
          success: true,
          events: [
            {
              id: "msg-owner",
              type: "message",
              sourceId: "src-1",
              occurredAt: "2026-07-20T10:00:00Z",
              title: "Ok",
              summary: "Ok",
              status: "sent",
            },
          ],
        } as any;
      },
    });

    const res = await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId });
    expect(res).toBeDefined();
    expect(historyCalls[0]).toBe(validStudentId);
  });

  it("3. notas no publicadas en Gradebook quedan excluidas como hechos definitivos", async () => {
    const unpublishedAssessment: StudentHistoryEvent = {
      id: "eval-unpub",
      type: "assessment",
      sourceId: "src-unpub",
      occurredAt: "2026-07-20T10:00:00Z",
      title: "Prueba No Publicada",
      summary: "Nota borrador",
      status: "draft",
      gradeNumeric: 4.0,
    };

    const { providerEvidence } = await filterMemoryEligibleEvidence([unpublishedAssessment]);
    expect(providerEvidence).toHaveLength(0);
  });

  it("4. correcciones IA no aprobadas quedan excluidas como hechos definitivos", async () => {
    const unapprovedGrading: StudentHistoryEvent = {
      id: "rec-unapproved",
      type: "assessment",
      sourceId: "src-unapproved",
      occurredAt: "2026-07-20T10:00:00Z",
      title: "Corrección IA Pendiente",
      summary: "Pendiente aprobación docente",
      status: "draft",
    };

    const { providerEvidence } = await filterMemoryEligibleEvidence([unapprovedGrading]);
    expect(providerEvidence).toHaveLength(0);
  });

  it("5. informes en estado draft se rotulan explícitamente como contexto provisional", async () => {
    const draftReport: StudentHistoryEvent = {
      id: "rep-draft",
      type: "report",
      sourceId: "src-draft",
      occurredAt: "2026-07-20T10:00:00Z",
      title: "Informe Borrador",
      summary: "Notas en desarrollo",
      status: "draft",
    };

    const { providerEvidence } = await filterMemoryEligibleEvidence([draftReport]);
    expect(providerEvidence).toHaveLength(1);
    expect(providerEvidence[0].kind).toBe("provisional_context");
    expect(providerEvidence[0].status).toBe("draft");
  });

  it("6. payload al proveedor minimizado no contiene owner ID, studentId, IDs internos ni metadatos técnicos", async () => {
    await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId });

    expect(gatewayCalls).toHaveLength(1);
    const call = gatewayCalls[0] as any;
    const promptText = call.prompt;

    expect(promptText).not.toContain(mockUserId);
    expect(promptText).not.toContain(validStudentId);
    expect(promptText).not.toContain("src-msg-1");
    expect(promptText).not.toContain("eval-uuid-1");
  });

  it("7. prompt prohíbe diagnósticos clínicos e instruye rotular inferencias", async () => {
    await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId });

    const call = gatewayCalls[0] as any;
    expect(call.prompt).toContain("No diagnostiques clínicamente.");
    expect(call.prompt).toContain("Separa hechos e inferencias.");
  });

  it("8. orquestación ejecuta runWithProfeaUsage y runAiGateway exactamente una vez", async () => {
    await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId });

    expect(usageCalls).toHaveLength(1);
    expect(gatewayCalls).toHaveLength(1);
    expect((usageCalls[0] as any).operationType).toBe("memory");
  });

  it("9. fallo al cargar el historial detiene la ejecución antes de invocar la IA", async () => {
    __setMemoryDeps({
      getStudentHistory: async () => ({ success: false, error: "Error DB" } as any),
    });

    await expect(
      generateStudentMemory({ studentId: validStudentId, courseId: validCourseId }),
    ).rejects.toThrow("No se pudo cargar la evidencia pedagógica.");

    expect(usageCalls).toHaveLength(0);
    expect(gatewayCalls).toHaveLength(0);
  });

  it("10. la memoria generada devuelve estructura de borrador válida", async () => {
    const memory = await generateStudentMemory({ studentId: validStudentId, courseId: validCourseId });

    expect(memory).toHaveProperty("strengths");
    expect(memory).toHaveProperty("improvements");
    expect(memory).toHaveProperty("evolution");
    expect(memory).toHaveProperty("action_plan");
  });

  it("11. safe_source_references guarda la proveniencia de los eventos elegibles utilizados", async () => {
    const events: StudentHistoryEvent[] = [
      {
        id: "msg-1",
        type: "message",
        sourceId: "src-msg-1",
        occurredAt: "2026-07-20T10:00:00Z",
        title: "Comunicación Apoderado",
        summary: "Enviado",
        status: "sent",
      },
    ];

    const { sourceReferences } = await filterMemoryEligibleEvidence(events);
    expect(sourceReferences).toHaveLength(1);
    expect(sourceReferences[0]).toEqual({
      type: "message",
      sourceId: "src-msg-1",
      occurredAt: "2026-07-20T10:00:00Z",
      title: "Comunicación Apoderado",
    });
  });

  it("12. generación no sobrescribe silenciosamente memorias aprobadas previamente", async () => {
    __setMemoryDeps({
      listStudentMemories: async () => ({ ok: true, data: [{ id: "mem-approved-1", status: "approved" }] } as any),
    });

    await expect(
      generateStudentMemory({ studentId: validStudentId, courseId: validCourseId }),
    ).rejects.toThrow("No se puede sobrescribir una memoria pedagógica que ya ha sido aprobada.");
  });
});
