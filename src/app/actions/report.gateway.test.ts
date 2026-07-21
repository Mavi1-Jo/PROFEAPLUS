import { describe, it, expect, vi, beforeEach } from "vitest";
import { runReportAgent } from "./report";
import { runGuardedAiGateway } from "@/lib/ai-orchestration/aulaguard";
import { getReportGraph } from "@/lib/ai/graph/report/workflow";
import { buildReportAiSafeContext } from "@/lib/ai-safety/report-safe-context";
import { prepareReportFreeTextForAi, type DataSafetyCheckResult } from "@/lib/ai-safety/data-safety-check";
import type { AiGatewayResponse } from "@/lib/ai/provider-gateway";

vi.mock("@/lib/ai-orchestration/aulaguard", () => ({
  runGuardedAiGateway: vi.fn(),
}));

vi.mock("@/lib/ai/graph/report/workflow", () => ({
  getReportGraph: vi.fn(),
}));

vi.mock("@/lib/ai-safety/report-safe-context", () => ({
  buildReportAiSafeContext: vi.fn(),
}));

vi.mock("@/lib/ai-safety/data-safety-check", () => ({
  prepareReportFreeTextForAi: vi.fn(),
}));

vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn().mockResolvedValue(true),
  isLegalAcceptanceRequiredError: vi.fn().mockReturnValue(false),
}));

vi.mock("@/lib/credits", () => ({
  estimateCredits: vi.fn(),
  reserveCredits: vi.fn(),
  commitCredits: vi.fn(),
  refundCredits: vi.fn(),
  CreditError: class CreditError extends Error {},
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockReturnValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-user-id" } } }),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: {} }),
    }),
  }),
}));

vi.mock("@/lib/usage", () => ({
  assertWithinPlanLimit: vi.fn().mockResolvedValue(true),
  recordUsageEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/ai-credits-rollout", () => ({
  isAiCreditsEnforcementEnabled: vi.fn().mockReturnValue(false),
}));

vi.mock("@/lib/ai-credits-plan-bridge", () => ({
  ensureMonthlyCreditsForUser: vi.fn().mockResolvedValue(undefined),
}));

describe("Report Action - Gateway & Safety Integration", () => {
  const dummyThreadId = "thread-123";
  const dummyInitialParams = {
    courseId: "course-1",
    docType: "informe_semestral",
  };

  const mockStream = vi.fn();
  const mockUpdateState = vi.fn();
  const mockGetState = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(getReportGraph).mockResolvedValue({
      stream: mockStream,
      updateState: mockUpdateState,
      getState: mockGetState,
    } as unknown as Awaited<ReturnType<typeof getReportGraph>>);

    mockStream.mockResolvedValue((async function* () {
      yield { redactor: { draftReport: { body: "Test" } } };
    })());

    mockGetState.mockResolvedValue({
      next: [],
      values: { draftReport: { body: "Test" } },
    });

    vi.mocked(buildReportAiSafeContext).mockReturnValue({
      safePromptContext: "Safe Context",
      safetyResult: { shouldBlock: false } as unknown as DataSafetyCheckResult,
      safeStudentContext: "",
    });

    vi.mocked(prepareReportFreeTextForAi).mockReturnValue({
      safeText: "Safe Feedback",
      safetyResult: { shouldBlock: false } as unknown as DataSafetyCheckResult,
    });
  });

  async function consumeGenerator(gen: AsyncGenerator) {
    const results = [];
    for await (const val of gen) {
      results.push(val);
    }
    return results;
  }

  it("1 & 2. Ejecución inicial transporta user.id y las tres banderas verdaderas", async () => {
    mockGetState.mockResolvedValueOnce({ next: [] }); // Initial run

    const gen = runReportAgent(dummyThreadId, dummyInitialParams);
    await consumeGenerator(gen);

    expect(mockStream).toHaveBeenCalled();
    const streamConfigArgs = mockStream.mock.calls[0][1];
    expect(streamConfigArgs.configurable.userId).toBe("test-user-id");
    expect(streamConfigArgs.configurable.reportSafetyMetadata).toEqual({
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
      blockedBeforeProvider: false,
    });
    expect(streamConfigArgs.configurable.thread_id).toBe(dummyThreadId);
  });

  it("3. Ejecución bloqueada por Safe Context no llama al grafo", async () => {
    vi.mocked(buildReportAiSafeContext).mockImplementation(() => {
      throw new Error("Blocked by safety");
    });
    mockGetState.mockResolvedValueOnce({ next: [] });

    const gen = runReportAgent(dummyThreadId, dummyInitialParams);
    const res = await consumeGenerator(gen);

    expect(mockStream).not.toHaveBeenCalled();
    expect(res).toEqual(expect.arrayContaining([expect.objectContaining({ error: "Blocked by safety" })]));
  });

  it("4, 5, 6. Resume con corrección revisa humanFeedback, usa updateState con texto sanitizado y transporta metadata/userId", async () => {
    mockGetState.mockResolvedValueOnce({ next: ["finalMaster"], values: {} }); // Resume mode

    const gen = runReportAgent(dummyThreadId, {}, "Unsafe feedback");
    await consumeGenerator(gen);

    expect(prepareReportFreeTextForAi).toHaveBeenCalledWith("Unsafe feedback");

    expect(mockUpdateState).toHaveBeenCalled();
    const updateArgs = mockUpdateState.mock.calls[0];
    expect(updateArgs[0].configurable.userId).toBe("test-user-id");
    expect(updateArgs[0].configurable.reportSafetyMetadata).toEqual({
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
      blockedBeforeProvider: false,
    });
    // Verifies updateState receives sanitized feedback, not the raw one
    expect(updateArgs[1]).toEqual({ humanFeedback: "Safe Feedback" });

    expect(mockStream).toHaveBeenCalled();
    const streamArgs = mockStream.mock.calls[0][1];
    expect(streamArgs.configurable.userId).toBe("test-user-id");
  });

  it("7. Resume de aprobación sin texto nuevo conserva seguridad", async () => {
    mockGetState.mockResolvedValueOnce({ next: ["finalMaster"], values: {} });

    const gen = runReportAgent(dummyThreadId, {}, ""); // Empty string = approval
    await consumeGenerator(gen);

    expect(prepareReportFreeTextForAi).not.toHaveBeenCalled();
    expect(mockUpdateState).not.toHaveBeenCalled(); // Approved directly

    expect(mockStream).toHaveBeenCalled();
    const streamArgs = mockStream.mock.calls[0][1];
    expect(streamArgs.configurable.reportSafetyMetadata).toEqual({
      safeContextApplied: true,
      dataSafetyCheckApplied: true,
      teacherReviewRequired: true,
      blockedBeforeProvider: false,
    });
  });

  it("8. Feedback bloqueado no llama a updateState ni stream", async () => {
    mockGetState.mockResolvedValueOnce({ next: ["finalMaster"], values: {} });
    vi.mocked(prepareReportFreeTextForAi).mockReturnValueOnce({
      safeText: "",
      safetyResult: { shouldBlock: true, teacherMessage: "No" } as unknown as DataSafetyCheckResult,
    });

    const gen = runReportAgent(dummyThreadId, {}, "Bad feedback");
    const res = await consumeGenerator(gen);

    expect(mockUpdateState).not.toHaveBeenCalled();
    expect(mockStream).not.toHaveBeenCalled();
    expect(res).toEqual(expect.arrayContaining([expect.objectContaining({ error: "No" })]));
  });

  it("9. Ausencia de checkpoint seguro detiene la reanudación", async () => {
    // Session lost: resuming (humanFeedback !== undefined) but next is empty
    mockGetState.mockResolvedValueOnce({ next: [] });

    const gen = runReportAgent(dummyThreadId, {}, "Feedback");
    const res = await consumeGenerator(gen);

    expect(mockStream).not.toHaveBeenCalled();
    expect(res).toEqual(expect.arrayContaining([
      expect.objectContaining({ error: expect.stringContaining("La sesión de generación expiró") })
    ]));
  });

  it("10. thread_id permanece idéntico", async () => {
    mockGetState.mockResolvedValueOnce({ next: [] });

    const gen = runReportAgent("my-thread-id", dummyInitialParams);
    await consumeGenerator(gen);

    expect(mockStream.mock.calls[0][1].configurable.thread_id).toBe("my-thread-id");
  });

  it("11 & 14 & 15. Fallback puede ejecutarse solo en el flujo inicial recuperable y usa runAiGateway", async () => {
    mockGetState.mockResolvedValueOnce({ next: [] });

    // Simulate infra error during stream
    mockStream.mockRejectedValueOnce(new Error("Checkpointer connection terminated"));
    vi.mocked(runGuardedAiGateway).mockResolvedValueOnce({ text: "Fallback report" } as unknown as AiGatewayResponse);

    const gen = runReportAgent(dummyThreadId, dummyInitialParams);
    const res = await consumeGenerator(gen);

    expect(runGuardedAiGateway).toHaveBeenCalled();
    const gatewayArgs = vi.mocked(runGuardedAiGateway).mock.calls[0][0];
    expect(gatewayArgs.operation).toBe("report_generate");
    expect(gatewayArgs.persistMetrics).toBe(false);

    // The fallback succeeded
    expect(res).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: "completed", draft: expect.objectContaining({ body: expect.stringContaining("Fallback report") }) })
    ]));
  });

  it("12. Fallback no se ejecuta durante resume", async () => {
    mockGetState.mockResolvedValueOnce({ next: ["finalMaster"], values: {} });

    // Simulate error during stream on resume
    mockStream.mockRejectedValueOnce(new Error("Checkpointer connection terminated"));

    const gen = runReportAgent(dummyThreadId, {}, "");
    const res = await consumeGenerator(gen);

    expect(runGuardedAiGateway).not.toHaveBeenCalled();
    expect(res).toEqual(expect.arrayContaining([
      expect.objectContaining({ error: expect.any(String) })
    ]));
  });

  it("13. Error del gateway/nodo no provoca segunda generación", async () => {
    mockGetState.mockResolvedValueOnce({ next: [] });
    // Error not from checkpointer but from gateway/API (e.g. 500)
    mockStream.mockRejectedValueOnce(new Error("GoogleGenerativeAI API error"));

    const gen = runReportAgent(dummyThreadId, dummyInitialParams);
    const res = await consumeGenerator(gen);

    // Fallback is only for checkpointer infra errors
    expect(runGuardedAiGateway).not.toHaveBeenCalled();
    expect(res).toEqual(expect.arrayContaining([
      expect.objectContaining({ error: expect.any(String) })
    ]));
  });
});
