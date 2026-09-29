/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { runReportAgent } from "./report";
import { __setMemoryDeps, generateStudentMemory } from "./memory";
import { mapUserFacingError } from "@/lib/ai/user-facing-error";
import { CreditError } from "@/lib/credits";

describe("COMPLETION-07: Usage and Errors Contract", () => {
  it("mapUserFacingError never exposes technical terms for infra errors", () => {
    const errorMsg = mapUserFacingError(new Error("connect ECONNREFUSED 127.0.0.1:5432 database_url"));
    expect(errorMsg).toBe("Hubo un problema de conexión temporal. Por favor intenta nuevamente.");
    expect(errorMsg.includes("ECONNREFUSED")).toBe(false);
    expect(errorMsg.includes("database_url")).toBe(false);
  });

  it("mapUserFacingError never exposes quota technical terms", () => {
    const errorMsg = mapUserFacingError(new Error("429 too many requests"));
    expect(errorMsg).toBe("Se alcanzó el límite temporal de IA. Intenta nuevamente en unos minutos.");
    expect(errorMsg.includes("429")).toBe(false);
  });

  it("mapUserFacingError maps CreditError without mentioning credits explicitly if not needed", () => {
    const errorMsg = mapUserFacingError(new CreditError("INSUFFICIENT_CREDITS", "Has alcanzado el límite"));
    expect(errorMsg).toBe("Has alcanzado el límite de uso de tu plan. Intenta nuevamente en tu próximo ciclo.");
  });

  it("memory checks safety and legal before running Usage Engine or Provider", async () => {
    let legalCalled = false;
    let safetyCalled = false;
    let usageCalled = false;
    let providerCalled = false;

    await __setMemoryDeps({
      requireCurrentLegalAcceptance: async () => {
        legalCalled = true;
        const u: unknown = { id: "123" };
        return { userId: "123", user: u as import("@supabase/supabase-js").User };
      },
      createClient: async () => {
        const mockEq = () => ({ eq: mockEq, single: async () => ({ data: {} }) });
        const mockClient: unknown = {
          auth: { getUser: async () => ({ data: { user: { id: "123" } }, error: null }) },
          from: () => ({ select: () => ({ eq: mockEq }) })
        };
        return mockClient as import("@supabase/supabase-js").SupabaseClient;
      },
      getStudentHistory: (async () => ({
        success: true,
        events: [
          {
            id: "msg-1",
            type: "message",
            sourceId: "src-1",
            occurredAt: "2026-07-20T10:00:00Z",
            title: "Ok",
            summary: "Ok",
            status: "sent",
          },
        ],
        documents: [],
        assessments: [],
        messages: [],
      })) as NonNullable<Parameters<typeof __setMemoryDeps>[0]["getStudentHistory"]>,
      buildMemoryAiSafeContext: () => {
        safetyCalled = true;
        throw new Error("Legal guard blocked");
      },
      runWithProfeaUsage: (() => {
        const usageMock: unknown = async (i: { execute: () => Promise<unknown> }) => {
          usageCalled = true;
          return { result: await i.execute(), credits: { consumed: 0, balance: 0, sufficient: true } };
        };
        return usageMock as NonNullable<Parameters<typeof __setMemoryDeps>[0]["runWithProfeaUsage"]>;
      })(),
      runAiGateway: async () => {
        providerCalled = true;
        const res: unknown = { text: "ok" };
        return res as Awaited<ReturnType<typeof import("@/lib/ai/provider-gateway").runAiGateway>>;
      }
    });

    let err: Error | null = null;
    try {
      await generateStudentMemory("student-1", "course-1", {});
    } catch (e) {
      err = e as Error;
    }

    expect(legalCalled).toBe(true);
    expect(safetyCalled).toBe(true);
    expect(usageCalled).toBe(false);
    expect(providerCalled).toBe(false);
  });
});
