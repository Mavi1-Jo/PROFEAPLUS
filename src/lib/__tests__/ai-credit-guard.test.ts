import { assertWithinPlanLimit } from "../usage";
import { runWithAiCredits } from "../ai-credit-guard";
import { reserveCredits, refundCredits, estimateCredits, commitCredits, CreditError } from "../credits";
import { isAiCreditsEnforcementEnabled } from "../ai-credits-rollout";
import { ensureMonthlyCreditsForUser } from "../ai-credits-plan-bridge";

// Need to mock the imports

vi.mock("../credits", async (importOriginal) => {
  const actual = await importOriginal();
  class MockCreditError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.name = 'CreditError';
      this.code = code;
    }
  }
  return {
    ...actual as any,
    reserveCredits: vi.fn(),
    refundCredits: vi.fn(),
    estimateCredits: vi.fn(),
    commitCredits: vi.fn(),
    CreditError: MockCreditError
  };
});



vi.mock("../ai-credits-rollout", () => ({
  isAiCreditsEnforcementEnabled: vi.fn()
}));

vi.mock("../ai-credits-plan-bridge", () => ({
  ensureMonthlyCreditsForUser: vi.fn()
}));

vi.mock("../usage", () => ({
  assertWithinPlanLimit: vi.fn().mockResolvedValue(true),
  recordUsageEvent: vi.fn().mockResolvedValue(undefined)
}));

describe("ai-credit-guard runWithAiCredits", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mocks for standard flow
    (isAiCreditsEnforcementEnabled as vi.Mock).mockReturnValue(true);
    (ensureMonthlyCreditsForUser as vi.Mock).mockResolvedValue({ ok: true });
    (estimateCredits as vi.Mock).mockResolvedValue({ creditsEstimate: 10 });
    (commitCredits as vi.Mock).mockResolvedValue({ finalCredits: 10, balanceAfter: 90 });
    // IMPORTANT: Make refund resolve correctly when not explicitly mocked to fail
    (refundCredits as vi.Mock).mockResolvedValue(undefined);
  });

  describe("execution error handling (refund)", () => {
    it("should attempt to refund credits and rethrow the error if execution fails", async () => {
      const mockReservation = {
        reservationId: "test-res-123",
        estimatedCredits: 10,
      };
      (reserveCredits as vi.Mock).mockResolvedValue(mockReservation);

      const executeError = new Error("AI execution failed");
      const mockExecute = vi.fn().mockRejectedValue(executeError);

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        metadata: { foo: "bar" },
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow("AI execution failed");

      expect(reserveCredits).toHaveBeenCalled();
      expect(mockExecute).toHaveBeenCalled();
      expect(refundCredits).toHaveBeenCalledWith({
        reservationId: "test-res-123",
        reason: "generation_failed",
        metadata: { operationType: "test-op", foo: "bar" }
      });
      // Should NOT call commit if execute fails
      expect(commitCredits).not.toHaveBeenCalled();
    });

    it("should still throw the AI error even if refund fails", async () => {
      const mockReservation = {
        reservationId: "test-res-456",
        estimatedCredits: 10,
      };
      (reserveCredits as vi.Mock).mockResolvedValue(mockReservation);

      const executeError = new Error("AI execution failed");
      const mockExecute = vi.fn().mockRejectedValue(executeError);

      // Make refund also fail
      (refundCredits as vi.Mock).mockRejectedValue(new Error("Refund failed"));

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow("AI execution failed");

      expect(refundCredits).toHaveBeenCalled();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        "[ai-credit-guard] Refund failed after AI error:",
        expect.any(Error)
      );

      // Cleanup spy
      consoleWarnSpy.mockRestore();
    });
  });

  describe("commit error handling", () => {
    it("should refund and throw an error if commit fails", async () => {
      const mockReservation = {
        reservationId: "test-res-789",
        estimatedCredits: 10,
      };
      (reserveCredits as vi.Mock).mockResolvedValue(mockReservation);

      const mockResult = { data: "success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      // Make commit fail
      (commitCredits as vi.Mock).mockRejectedValue(new Error("Commit failed"));
      // Refund will succeed implicitly because it returns undefined by default via vi.fn() mock and beforeEach

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        metadata: { foo: "baz" },
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow(
        "La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente."
      );

      expect(mockExecute).toHaveBeenCalled();
      expect(commitCredits).toHaveBeenCalledWith({ reservationId: "test-res-789" });

      // It should try to refund since commit failed
      expect(refundCredits).toHaveBeenCalledWith({
        reservationId: "test-res-789",
        reason: "commit_failed",
        metadata: { operationType: "test-op", foo: "baz" }
      });

      consoleErrorSpy.mockRestore();
    });

    it("should throw a more severe error if commit and refund both fail", async () => {
      const mockReservation = {
        reservationId: "test-res-000",
        estimatedCredits: 10,
      };
      (reserveCredits as vi.Mock).mockResolvedValue(mockReservation);

      const mockResult = { data: "success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      // Make commit fail
      (commitCredits as vi.Mock).mockRejectedValue(new Error("Commit failed"));
      // Make refund fail
      (refundCredits as vi.Mock).mockRejectedValue(new Error("Refund failed"));

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow(
        "La generación terminó, pero no pudimos cerrar correctamente el uso de Créditos IA. Intenta nuevamente o contacta soporte."
      );

      expect(mockExecute).toHaveBeenCalled();
      expect(commitCredits).toHaveBeenCalled();
      expect(refundCredits).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });

  describe("reservation error handling", () => {
    it("should throw specific user-friendly error on insufficient credits", async () => {
      (reserveCredits as vi.Mock).mockRejectedValue(
        new CreditError("INSUFFICIENT_CREDITS", "Not enough credits")
      );

      const mockExecute = vi.fn();

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow(
        "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA."
      );

      expect(reserveCredits).toHaveBeenCalled();
      expect(mockExecute).not.toHaveBeenCalled();
    });

    it("should fallback to legacy on CREDIT_ENGINE_UNAVAILABLE error", async () => {
      (reserveCredits as vi.Mock).mockRejectedValue(
        new CreditError("CREDIT_ENGINE_UNAVAILABLE", "Engine not available")
      );

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const mockResult = { data: "legacy-success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      const result = await runWithAiCredits(input);

      expect(result.result).toEqual(mockResult);
      expect(result.credits.engine).toBe("legacy");
      expect(mockExecute).toHaveBeenCalled();

      consoleWarnSpy.mockRestore();
    });

    it("should throw generic error for other CreditErrors", async () => {
      (reserveCredits as vi.Mock).mockRejectedValue(
        new CreditError("USER_NOT_FOUND", "User not found")
      );

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const mockExecute = vi.fn();

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow(
        "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente."
      );

      expect(reserveCredits).toHaveBeenCalled();
      expect(mockExecute).not.toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });

  describe("successful execution", () => {
    it("should reserve, execute, and commit successfully", async () => {
      const mockReservation = {
        reservationId: "test-res-success",
        estimatedCredits: 15,
      };
      (reserveCredits as vi.Mock).mockResolvedValue(mockReservation);

      const mockResult = { data: "success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      (estimateCredits as vi.Mock).mockResolvedValue({ creditsEstimate: 15 });
      (commitCredits as vi.Mock).mockResolvedValue({ finalCredits: 15, balanceAfter: 85 });

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      const result = await runWithAiCredits(input);

      expect(reserveCredits).toHaveBeenCalledWith({
        userId: "user-1",
        operationType: "test-op",
        estimatedCredits: 15,
        mode: "standard",
        metadata: undefined,
      });
      expect(mockExecute).toHaveBeenCalled();
      expect(commitCredits).toHaveBeenCalledWith({ reservationId: "test-res-success" });

      expect(result).toEqual({
        result: mockResult,
        credits: {
          engine: "credits",
          reservationId: "test-res-success",
          estimatedCredits: 15,
          finalCredits: 15,
          balanceAfter: 85,
        }
      });
    });
  });

  describe("legacy fallback", () => {
    it("should use legacy engine if AI credits are not enabled", async () => {
      (isAiCreditsEnforcementEnabled as vi.Mock).mockReturnValue(false);

      const mockResult = { data: "legacy-success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      const result = await runWithAiCredits(input);

      expect(result.result).toEqual(mockResult);
      expect(result.credits.engine).toBe("legacy");
      expect(mockExecute).toHaveBeenCalled();
      expect(reserveCredits).not.toHaveBeenCalled();
    });

    it("should use legacy engine if ensureMonthlyCreditsForUser returns ok: false", async () => {
      (ensureMonthlyCreditsForUser as vi.Mock).mockResolvedValue({ ok: false, reason: "free_plan" });
      const consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

      const mockResult = { data: "legacy-success" };
      const mockExecute = vi.fn().mockResolvedValue(mockResult);

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      const result = await runWithAiCredits(input);

      expect(result.result).toEqual(mockResult);
      expect(result.credits.engine).toBe("legacy");
      expect(mockExecute).toHaveBeenCalled();
      expect(reserveCredits).not.toHaveBeenCalled();

      consoleInfoSpy.mockRestore();
    });
  });

  describe("legacy fallback limit reached", () => {
    it("should throw an error if the user has reached their legacy plan limit", async () => {
      (isAiCreditsEnforcementEnabled as vi.Mock).mockReturnValue(false);

            (assertWithinPlanLimit as vi.Mock).mockResolvedValue(false);

      const mockExecute = vi.fn();

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow(
        "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan."
      );

      expect(mockExecute).not.toHaveBeenCalled();
    });
  });

  describe("unhandled generic errors during reservation", () => {
    it("should just throw the error if it is not a CreditError", async () => {
      // Must set ensureMonthlyCreditsForUser to return ok: true to get past the bridge check
            (ensureMonthlyCreditsForUser as vi.Mock).mockResolvedValue({ ok: true });

            (isAiCreditsEnforcementEnabled as vi.Mock).mockReturnValue(true);

      const genericError = new Error("Some generic error");
      (reserveCredits as vi.Mock).mockRejectedValue(genericError);

      const mockExecute = vi.fn();

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow("Some generic error");

      expect(reserveCredits).toHaveBeenCalled();
      expect(mockExecute).not.toHaveBeenCalled();
    });
  });

  describe("estimateCredits unhandled generic errors", () => {
    it("should just throw the error if estimateCredits fails with generic error", async () => {
      // Must set ensureMonthlyCreditsForUser to return ok: true to get past the bridge check
            (ensureMonthlyCreditsForUser as vi.Mock).mockResolvedValue({ ok: true });

            (isAiCreditsEnforcementEnabled as vi.Mock).mockReturnValue(true);

      const genericError = new Error("Some generic error from estimate");
      // MOCK ESTIMATE NOT RESERVE, MUST RESET MOCK FROM BEFORE EACH
      (estimateCredits as vi.Mock).mockReset();
      (estimateCredits as vi.Mock).mockRejectedValueOnce(genericError);

      (reserveCredits as vi.Mock).mockReset();

      const mockExecute = vi.fn();

      const input = {
        userId: "user-1",
        operationType: "test-op",
        legacyEventType: "test-legacy",
        execute: mockExecute,
      };

      await expect(runWithAiCredits(input)).rejects.toThrow("Some generic error from estimate");

      expect(estimateCredits).toHaveBeenCalled();
      expect(reserveCredits).not.toHaveBeenCalled();
      expect(mockExecute).not.toHaveBeenCalled();
    });
  });

});
