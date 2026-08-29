/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: async () => ({ userId: "user-123", user: {} }),
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-123" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: "c1", user_id: "user-123" }, error: null }),
          }),
          maybeSingle: async () => ({ data: { id: "c1", user_id: "user-123" }, error: null }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/profea-usage", () => ({
  runWithProfeaUsage: async (i: any) => ({ result: await i.execute() }),
}));

let capturedUpdatedState: any = null;
let graphStateNext: string[] = ["humanFeedback"];

vi.mock("@/lib/ai/graph/grading/workflow", () => ({
  getGradingGraph: async () => ({
    getState: async () => ({
      next: graphStateNext,
      values: {
        title: "Evaluación Test",
        courseLevel: "4° Básico",
        studentResponse: "Respuesta de prueba",
      },
    }),
    updateState: async (_config: any, stateUpdate: any, _node: any) => {
      capturedUpdatedState = stateUpdate;
    },
    stream: async function* (_input: any) {
      yield {
        corrector: {
          draftEvaluation: {
            suggested_grade: "6.0",
            feedback_for_student: "Revisión completada",
          },
        },
      };
    },
  }),
}));

import { runGradingAgent } from "@/app/actions/grading";
import { prepareEvaluationFreeTextForAi } from "@/lib/ai-safety/data-safety-check";

describe("PA02: Grading Human Feedback Data Safety & Minimization", () => {
  beforeEach(() => {
    capturedUpdatedState = null;
    graphStateNext = ["humanFeedback"];
  });

  it("sanitizes and minimizes safe humanFeedback before passing it to graph.updateState", async () => {
    // Synthetic feedback containing student name pattern that canonical helper redacts (yellow finding) and extra whitespace
    const rawFeedback = "Por favor revisar   la redacción de el alumno Juan Pérez   y mejorar sugerencias formativas.";
    const expectedSafe = prepareEvaluationFreeTextForAi(rawFeedback);

    // Canonical helper accepts (shouldBlock: false) and sanitizes student name to generic intro
    expect(expectedSafe.safetyResult.shouldBlock).toBe(false);
    expect(expectedSafe.safeText).toBeDefined();
    expect(expectedSafe.safeText).not.toBe(rawFeedback);
    expect(expectedSafe.safeText).toContain("el alumno");
    expect(expectedSafe.safeText).not.toContain("Juan Pérez");

    const generator = runGradingAgent("thread-123", {}, rawFeedback);
    const events: any[] = [];
    for await (const event of generator) {
      events.push(event);
    }

    // Verify graph received the sanitized safeText, not the raw un-sanitized string
    expect(capturedUpdatedState).toBeDefined();
    expect(capturedUpdatedState).toEqual({ humanFeedback: expectedSafe.safeText });
    expect(capturedUpdatedState.humanFeedback).toBe(expectedSafe.safeText);
    expect(capturedUpdatedState.humanFeedback).not.toBe(rawFeedback);
  });

  it("yields error and blocks graph execution when humanFeedback contains direct Chilean RUT personal data", async () => {
    const rutFeedback = "Por favor ajustar la nota de la evaluación para RUT 12.345.678-9";
    const checkResult = prepareEvaluationFreeTextForAi(rutFeedback);

    expect(checkResult.safetyResult.shouldBlock).toBe(true);
    expect(checkResult.safetyResult.blockedReason).toBe("personal_data");

    const generator = runGradingAgent("thread-123", {}, rutFeedback);
    const events: any[] = [];
    for await (const event of generator) {
      events.push(event);
    }

    // Graph must NOT be updated
    expect(capturedUpdatedState).toBeNull();

    // Generator must yield error event with teacher message
    const errorEvent = events.find((e) => e.error);
    expect(errorEvent).toBeDefined();
    expect(errorEvent.error).toBeTruthy();
  });

  it("yields error and blocks graph execution when humanFeedback contains health or diagnosis data", async () => {
    const healthFeedback = "Por favor corregir la nota considerando que el estudiante tiene diagnóstico de TDAH severo.";
    const checkResult = prepareEvaluationFreeTextForAi(healthFeedback);

    expect(checkResult.safetyResult.shouldBlock).toBe(true);
    expect(checkResult.safetyResult.blockedReason).toBe("health_or_diagnosis");

    const generator = runGradingAgent("thread-123", {}, healthFeedback);
    const events: any[] = [];
    for await (const event of generator) {
      events.push(event);
    }

    // Graph must NOT be updated
    expect(capturedUpdatedState).toBeNull();

    // Generator must yield an error
    const errorEvent = events.find((e) => e.error);
    expect(errorEvent).toBeDefined();
    expect(errorEvent.error).toBeTruthy();
  });

  it("handles empty or whitespace-only feedback gracefully without stringifying undefined or null", async () => {
    const generator = runGradingAgent("thread-123", {}, "   ");
    const events: any[] = [];
    for await (const event of generator) {
      events.push(event);
    }

    // Whitespace feedback triggers the approval path without calling updateState
    expect(capturedUpdatedState).toBeNull();
    const approvedStep = events.find((e) => e.step && e.step.includes("Profesor aprobó"));
    expect(approvedStep).toBeDefined();
  });

  it("handles initial run with undefined humanFeedback without calling updateState", async () => {
    graphStateNext = []; // Initial run: no next pending state

    const generator = runGradingAgent("thread-123", {
      title: "Prueba",
      studentResponse: "Texto estudiante",
    });
    const events: any[] = [];
    for await (const event of generator) {
      events.push(event);
    }

    expect(capturedUpdatedState).toBeNull();
    const initialStep = events.find((e) => e.step && e.step.includes("Evaluador Inicial"));
    expect(initialStep).toBeDefined();
  });
});
