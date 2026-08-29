import { describe, it, expect, vi } from "vitest";
import { runGuardedAiOperation } from "@/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation";
import { buildAulaGuardServerContext } from "@/lib/ai-orchestration/aulaguard/integration/server-context";
import { noopEvidenceSink } from "@/lib/ai-orchestration/aulaguard/operational-evidence/noop-sink";
import { InMemoryEvidenceSink } from "@/lib/ai-orchestration/aulaguard/operational-evidence/in-memory-sink";
import type { AulaGuardEvidenceSink } from "@/lib/ai-orchestration/aulaguard/operational-evidence/sink";
import type { AulaGuardOperationalEvent, AulaGuardEvidenceSinkStatus } from "@/lib/ai-orchestration/aulaguard/operational-evidence/types";

function createTestServerContext(opKey = "monthly_planning_analyze") {
  return buildAulaGuardServerContext({
    requestId: `req_${Date.now()}_test`,
    idempotencyKey: `idemp_${Date.now()}_test`,
    userKey: "user_test_pa07",
    operationKey: opKey,
    resolvedPlanTier: "paid",
    resolvedPlanStatus: "resolved",
    resolvedUsageStatus: "complete",
    userText: "Generar planificación mensual para matemáticas 6to básico",
    retryCount: 0,
    nowMs: Date.now()
  });
}

describe("PA07 — AulaGuard Truthful Sink Telemetry & True Status Propagation", () => {
  it("1. NOOP sink returns 'noop' and propagates sinkStatus = 'noop'", async () => {
    const ctx = createTestServerContext();
    const spy = vi.spyOn(noopEvidenceSink, "record");

    let executed = false;
    const result = await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: noopEvidenceSink,
      execute: async () => {
        executed = true;
        return { plan: "plan_content" };
      }
    });

    expect(executed).toBe(true);
    expect(result).toEqual({ plan: "plan_content" });
    expect(spy).toHaveBeenCalledTimes(1);

    const recordedEvent = spy.mock.calls[0][0] as AulaGuardOperationalEvent;
    expect(recordedEvent.sinkStatus).toBe("noop");
    expect(recordedEvent.phase).toBe("execution_completed");
    expect(recordedEvent.resultClass).toBe("success");
    expect(recordedEvent.containsRawInput).toBe(false);

    spy.mockRestore();
  });

  it("2. Successful real sink returns 'recorded' and propagates sinkStatus = 'recorded'", async () => {
    const ctx = createTestServerContext();
    const sink = new InMemoryEvidenceSink();

    let executorCalls = 0;
    const result = await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: sink,
      execute: async () => {
        executorCalls++;
        return "pedagogical_output";
      }
    });

    expect(executorCalls).toBe(1);
    expect(result).toBe("pedagogical_output");

    const events = sink.getEvents();
    expect(events.length).toBe(1);
    expect(events[0].sinkStatus).toBe("recorded");
    expect(events[0].phase).toBe("execution_completed");
    expect(events[0].resultClass).toBe("success");
    expect(events[0].executorCallsObserved).toBe(1);
    expect(events[0].containsRawInput).toBe(false);
  });

  it("3. Real sink returning 'failed_safe' WITHOUT throwing truthfully propagates sinkStatus = 'failed_safe'", async () => {
    const ctx = createTestServerContext();
    let recordAttempts = 0;
    let capturedEvent: AulaGuardOperationalEvent | null = null;

    const nonThrowingFailSink: AulaGuardEvidenceSink = {
      sinkName: "NonThrowingFailSink",
      async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
        recordAttempts++;
        capturedEvent = event;
        return "failed_safe";
      }
    };

    let executed = false;
    const result = await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: nonThrowingFailSink,
      execute: async () => {
        executed = true;
        return "safe_pedagogical_result";
      }
    });

    expect(executed).toBe(true);
    expect(result).toBe("safe_pedagogical_result");
    expect(recordAttempts).toBe(1);
    expect(capturedEvent).not.toBeNull();
    // Regression proof: the returned 'failed_safe' status must be reflected on the event, NOT discarded or left as 'recorded'
    expect(capturedEvent!.sinkStatus).toBe("failed_safe");
  });

  it("4. Rejecting/throwing real sink fails safely, sets sinkStatus = 'failed_safe', without breaking operation", async () => {
    const ctx = createTestServerContext();
    let recordAttempts = 0;
    let capturedEvent: AulaGuardOperationalEvent | null = null;

    const throwingSink: AulaGuardEvidenceSink = {
      sinkName: "ThrowingRealSink",
      async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
        recordAttempts++;
        capturedEvent = event;
        throw new Error("DB Connection Timeout in Sink");
      }
    };

    let executed = false;
    const result = await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: throwingSink,
      execute: async () => {
        executed = true;
        return "safe_pedagogical_result";
      }
    });

    expect(executed).toBe(true);
    expect(result).toBe("safe_pedagogical_result");
    expect(recordAttempts).toBe(1);
    expect(capturedEvent).not.toBeNull();
    expect(capturedEvent!.sinkStatus).toBe("failed_safe");
  });

  it("5. Execution error + successful sink: rethrows original error and propagates 'recorded'", async () => {
    const ctx = createTestServerContext();
    let capturedEvent: AulaGuardOperationalEvent | null = null;

    const recordingSink: AulaGuardEvidenceSink = {
      sinkName: "RecordingSink",
      async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
        capturedEvent = event;
        return "recorded";
      }
    };

    let caughtError: unknown = null;
    try {
      await runGuardedAiOperation({
        serverContext: ctx,
        evidenceSink: recordingSink,
        execute: async () => {
          throw new Error("Original Pedagogical Error 1");
        }
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toBe("Original Pedagogical Error 1");
    expect(capturedEvent).not.toBeNull();
    expect(capturedEvent!.phase).toBe("execution_failed");
    expect(capturedEvent!.sinkStatus).toBe("recorded");
  });

  it("6. Execution error + non-throwing 'failed_safe' sink: rethrows original error and propagates 'failed_safe'", async () => {
    const ctx = createTestServerContext();
    let capturedEvent: AulaGuardOperationalEvent | null = null;

    const nonThrowingFailSink: AulaGuardEvidenceSink = {
      sinkName: "NonThrowingFailSink",
      async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
        capturedEvent = event;
        return "failed_safe";
      }
    };

    let caughtError: unknown = null;
    try {
      await runGuardedAiOperation({
        serverContext: ctx,
        evidenceSink: nonThrowingFailSink,
        execute: async () => {
          throw new Error("Original Pedagogical Error 2");
        }
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toBe("Original Pedagogical Error 2");
    expect(capturedEvent).not.toBeNull();
    expect(capturedEvent!.phase).toBe("execution_failed");
    expect(capturedEvent!.sinkStatus).toBe("failed_safe");
  });

  it("7. Execution error + throwing sink: rethrows original error and sets 'failed_safe'", async () => {
    const ctx = createTestServerContext();
    let capturedEvent: AulaGuardOperationalEvent | null = null;

    const throwingSink: AulaGuardEvidenceSink = {
      sinkName: "ThrowingSink",
      async record(event: AulaGuardOperationalEvent): Promise<AulaGuardEvidenceSinkStatus> {
        capturedEvent = event;
        throw new Error("Sink error during execution failure");
      }
    };

    let caughtError: unknown = null;
    try {
      await runGuardedAiOperation({
        serverContext: ctx,
        evidenceSink: throwingSink,
        execute: async () => {
          throw new Error("Original Pedagogical Error 3");
        }
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toBe("Original Pedagogical Error 3");
    expect(capturedEvent).not.toBeNull();
    expect(capturedEvent!.phase).toBe("execution_failed");
    expect(capturedEvent!.sinkStatus).toBe("failed_safe");
  });

  it("8. Structural privacy & invariant assurance: no raw input, observe_only mode preserved", async () => {
    const ctx = createTestServerContext();
    const sink = new InMemoryEvidenceSink();

    await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: sink,
      execute: async () => "ok"
    });

    const events = sink.getEvents();
    expect(events.length).toBe(1);
    const ev = events[0];

    expect(ev.containsRawInput).toBe(false);
    expect(ev.containsRawOutput).toBe(false);
    expect(ev.containsStudentData).toBe(false);
    expect(ev.exposedToClient).toBe(false);
    expect(ev.scopeEffectiveDecision).toBe("allow"); // observe_only shadow mode
  });

  it("9. Single execution guarantee: executor and record called exactly once", async () => {
    const ctx = createTestServerContext();
    let executorCount = 0;
    let recordCount = 0;

    const countingSink: AulaGuardEvidenceSink = {
      sinkName: "CountingSink",
      async record(): Promise<AulaGuardEvidenceSinkStatus> {
        recordCount++;
        return "recorded";
      }
    };

    await runGuardedAiOperation({
      serverContext: ctx,
      evidenceSink: countingSink,
      execute: async () => {
        executorCount++;
        return "result";
      }
    });

    expect(executorCount).toBe(1);
    expect(recordCount).toBe(1);
  });
});
