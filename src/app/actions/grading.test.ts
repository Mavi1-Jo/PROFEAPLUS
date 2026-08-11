/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));

process.env.GEMINI_API_KEY = "mock";
process.env.GOOGLE_API_KEY = "mock";

let legalCalled = false;
let clientCalled = false;

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => {
    legalCalled = true;
    return { userId: "123", user: {} as any };
  },
  isLegalAcceptanceRequiredError: () => false,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    clientCalled = true;
    return {
      auth: { getUser: async () => ({ data: { user: { id: "123" } } }) },
      from: () => ({
        select: () => ({
          eq: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    } as any;
  },
}));

vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: any) => ({ result: await i.execute() }) as any,
}));

vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: async () => ({
    getState: async () => ({ next: [], values: {} }),
    stream: async function* () {
      yield {};
    },
  }),
}));

import { runGradingAgent } from "./grading";

describe("grading actions security tests", () => {
  it("validates security rules and attachment handling", async () => {
    let errorFound = false;

    const agentStream = runGradingAgent("test-thread", {
      title: "Test",
      studentResponse: "",
      attachmentIds: ["00000000-0000-0000-0000-000000000000"],
    });

    for await (const event of agentStream) {
      if (event.error) {
        errorFound = true;
        expect(
          event.error.includes("No pudimos procesar los adjuntos de forma segura")
        ).toBe(true);
      }
    }

    expect(errorFound).toBe(true);
    expect(legalCalled).toBe(true);
    expect(clientCalled).toBe(true);
  });
});
