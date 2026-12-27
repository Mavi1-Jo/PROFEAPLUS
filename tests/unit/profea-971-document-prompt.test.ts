import { describe, it, expect, vi } from "vitest";
import type { AiGatewayRequest } from "@/lib/ai/provider-gateway";

const gateway = vi.fn(async (req: AiGatewayRequest) => ({
  text: JSON.stringify({ title: "t", objective: "o", audience: "a", content_md: "c", teacher_notes: "n", risk_level: "low" }),
  provider: "google_gemini" as const,
  operation: req.operation,
  metrics: { estimatedInputTokens: 1, estimatedOutputTokens: 1, estimatedTotalTokens: 2, estimatedCostUsd: 0, latencyMs: 1, blockedBeforeProvider: false },
}));

vi.mock("@/lib/ai/provider-gateway", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/provider-gateway")>()),
  runAiGateway: (req: AiGatewayRequest) => gateway(req),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => {
    const result = { data: [], error: null };
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "neq", "order", "limit", "insert"]) query[method] = () => query;
    query.single = async () => ({ data: { id: "doc-1" }, error: null });
    query.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
    return { auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) }, from: () => query };
  }),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: () => false,
}));

vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (args) => ({ result: await args.execute({ planKey: "profea_plus", userId: "user-1", creditsRemaining: 1, creditsTotal: 1 }) })),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { generateInstitutionalDocument } from "@/app/actions/institutional-documents";

describe("PROFEA-971 — el acta con pocos datos no narra temas", () => {
  it("prohíbe escribir temario, objetivo o desarrollo que el docente no escribió", async () => {
    await generateInstitutionalDocument({
      documentType: "meeting_minutes",
      objective: "Acta de reunión de apoderados de 5° básico",
      additionalContext: "Fue la primera reunión del año.",
    });

    const sent = gateway.mock.calls[0][0].prompt;
    expect(sent).toContain("tampoco en el temario, la tabla, el objetivo, la introducción ni el cierre");
    expect(sent).toContain("[tema 1]");
  });
});
