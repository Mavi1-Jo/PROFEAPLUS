import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runWithAiCredits } from '../ai-credit-guard';
import { CreditError } from '../credits';
import * as creditsModule from '../credits';
import * as aiCreditsRolloutModule from '../ai-credits-rollout';
import * as aiCreditsPlanBridgeModule from '../ai-credits-plan-bridge';

// Setup mocks
vi.mock('../credits', () => ({
  CreditError: class CreditError extends Error {
    code: string;
    details?: unknown;
    constructor(code: string, message: string, details?: unknown) {
      super(message);
      this.name = 'CreditError';
      this.code = code;
      this.details = details;
    }
  },
  estimateCredits: vi.fn(),
  reserveCredits: vi.fn(),
  commitCredits: vi.fn(),
  refundCredits: vi.fn(),
}));

vi.mock('../ai-credits-rollout', () => ({
  isAiCreditsEnforcementEnabled: vi.fn(),
}));

vi.mock('../ai-credits-plan-bridge', () => ({
  ensureMonthlyCreditsForUser: vi.fn(),
}));

vi.mock('../usage', () => ({
  assertWithinPlanLimit: vi.fn(),
  recordUsageEvent: vi.fn(),
}));

describe('runWithAiCredits', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('handles INSUFFICIENT_CREDITS', () => {
    it('throws error with user-friendly message when INSUFFICIENT_CREDITS is encountered', async () => {
      // Setup the environment so the feature is enabled and grant is successful
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      // Simulate the estimateCredits throwing INSUFFICIENT_CREDITS error
      vi.mocked(creditsModule.estimateCredits).mockRejectedValue(
        new creditsModule.CreditError('INSUFFICIENT_CREDITS', 'Not enough credits')
      );

      const executeMock = vi.fn().mockResolvedValue('success');

      await expect(
        runWithAiCredits({
          userId: 'user-123',
          operationType: 'testOp',
          legacyEventType: 'legacyTest',
          execute: executeMock,
        })
      ).rejects.toThrow('No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA.');

      // Verify that the execute function was NOT called
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('throws error with user-friendly message when reserveCredits throws INSUFFICIENT_CREDITS', async () => {
      // Setup the environment so the feature is enabled and grant is successful
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      // estimate succeeds, but reserve throws
      vi.mocked(creditsModule.estimateCredits).mockResolvedValue({ creditsEstimate: 5 } as any);
      vi.mocked(creditsModule.reserveCredits).mockRejectedValue(
        new creditsModule.CreditError('INSUFFICIENT_CREDITS', 'Not enough credits during reservation')
      );

      const executeMock = vi.fn().mockResolvedValue('success');

      await expect(
        runWithAiCredits({
          userId: 'user-123',
          operationType: 'testOp',
          legacyEventType: 'legacyTest',
          execute: executeMock,
        })
      ).rejects.toThrow('No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA.');

      // Verify that the execute function was NOT called
      expect(executeMock).not.toHaveBeenCalled();
    });
  });

  describe('handles other CreditErrors', () => {
    it('throws generic validation error when unknown CreditError is encountered', async () => {
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      vi.mocked(creditsModule.estimateCredits).mockRejectedValue(
        new creditsModule.CreditError('UNKNOWN_ERROR', 'Something went wrong')
      );

      const executeMock = vi.fn().mockResolvedValue('success');

      await expect(
        runWithAiCredits({
          userId: 'user-123',
          operationType: 'testOp',
          legacyEventType: 'legacyTest',
          execute: executeMock,
        })
      ).rejects.toThrow('No pudimos validar tus Créditos IA en este momento. Intenta nuevamente.');

      expect(executeMock).not.toHaveBeenCalled();
    });

    it('falls back to legacy when CREDIT_ENGINE_UNAVAILABLE is encountered', async () => {
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      vi.mocked(creditsModule.estimateCredits).mockRejectedValue(
        new creditsModule.CreditError('CREDIT_ENGINE_UNAVAILABLE', 'Engine down')
      );

      const usageModule = await import('../usage');
      vi.mocked(usageModule.assertWithinPlanLimit).mockResolvedValue(true);
      vi.mocked(usageModule.recordUsageEvent).mockResolvedValue(undefined);

      const executeMock = vi.fn().mockResolvedValue('success');

      const result = await runWithAiCredits({
        userId: 'user-123',
        operationType: 'testOp',
        legacyEventType: 'legacyTest',
        execute: executeMock,
      });

      expect(executeMock).toHaveBeenCalled();
      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
      expect(usageModule.assertWithinPlanLimit).toHaveBeenCalledWith('user-123', 'legacyTest', 1);
      expect(usageModule.recordUsageEvent).toHaveBeenCalledWith('user-123', 'legacyTest', 1);
    });
  });

  describe('handles AI execution failures', () => {
    it('refunds credits and rethrows error when execute fails', async () => {
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      vi.mocked(creditsModule.estimateCredits).mockResolvedValue({ creditsEstimate: 5 } as any);
      vi.mocked(creditsModule.reserveCredits).mockResolvedValue({
        reservationId: 'res-123',
        estimatedCredits: 5,
        ok: true, idempotent: false, balanceAfter: 100, expiresAt: new Date(), lotsUsed: []
      } as any);

      const executeError = new Error('AI generation failed');
      const executeMock = vi.fn().mockRejectedValue(executeError);

      await expect(
        runWithAiCredits({
          userId: 'user-123',
          operationType: 'testOp',
          legacyEventType: 'legacyTest',
          metadata: { additional: 'data' },
          execute: executeMock,
        })
      ).rejects.toThrow('AI generation failed');

      expect(executeMock).toHaveBeenCalled();
      expect(creditsModule.refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'generation_failed',
        metadata: { operationType: 'testOp', additional: 'data' },
      });
    });
  });

  describe('handles commit failures', () => {
    it('attempts to refund and throws specific error when commit fails', async () => {
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      vi.mocked(creditsModule.estimateCredits).mockResolvedValue({ creditsEstimate: 5 } as any);
      vi.mocked(creditsModule.reserveCredits).mockResolvedValue({
        reservationId: 'res-123',
        estimatedCredits: 5,
        ok: true, idempotent: false, balanceAfter: 100, expiresAt: new Date(), lotsUsed: []
      } as any);

      const executeMock = vi.fn().mockResolvedValue('success');
      vi.mocked(creditsModule.commitCredits).mockRejectedValue(new Error('Commit failed'));

      await expect(
        runWithAiCredits({
          userId: 'user-123',
          operationType: 'testOp',
          legacyEventType: 'legacyTest',
          metadata: { additional: 'data' },
          execute: executeMock,
        })
      ).rejects.toThrow('La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente.');

      expect(executeMock).toHaveBeenCalled();
      expect(creditsModule.commitCredits).toHaveBeenCalledWith({ reservationId: 'res-123' });
      expect(creditsModule.refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'commit_failed',
        metadata: { operationType: 'testOp', additional: 'data' },
      });
    });
  });

  describe('handles successful flow', () => {
    it('estimates, reserves, executes, and commits successfully', async () => {
      vi.mocked(aiCreditsRolloutModule.isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(aiCreditsPlanBridgeModule.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true } as any);

      vi.mocked(creditsModule.estimateCredits).mockResolvedValue({ creditsEstimate: 5 } as any);
      vi.mocked(creditsModule.reserveCredits).mockResolvedValue({
        reservationId: 'res-123',
        estimatedCredits: 5,
        ok: true, idempotent: false, balanceAfter: 100, expiresAt: new Date(), lotsUsed: []
      } as any);
      vi.mocked(creditsModule.commitCredits).mockResolvedValue({
        finalCredits: 4,
        balanceAfter: 96,
        ok: true, idempotent: false, reservationId: "res-123", estimatedCredits: 5, refunded: 0
      } as any);

      const executeMock = vi.fn().mockResolvedValue('success-result');

      const result = await runWithAiCredits({
        userId: 'user-123',
        operationType: 'testOp',
        legacyEventType: 'legacyTest',
        mode: 'ahorro',
        execute: executeMock,
      });

      expect(creditsModule.estimateCredits).toHaveBeenCalledWith('testOp', 'ahorro');
      expect(creditsModule.reserveCredits).toHaveBeenCalledWith({
        userId: 'user-123',
        operationType: 'testOp',
        estimatedCredits: 5,
        mode: 'ahorro',
        metadata: undefined,
      });
      expect(executeMock).toHaveBeenCalled();
      expect(creditsModule.commitCredits).toHaveBeenCalledWith({ reservationId: 'res-123' });

      expect(result).toEqual({
        result: 'success-result',
        credits: {
          engine: 'credits',
          reservationId: 'res-123',
          estimatedCredits: 5,
          finalCredits: 4,
          balanceAfter: 96,
        },
      });
    });
  });
});
