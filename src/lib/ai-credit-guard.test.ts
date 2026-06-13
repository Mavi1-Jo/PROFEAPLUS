import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runWithAiCredits } from './ai-credit-guard';
import * as creditsMod from './credits';
import * as rolloutMod from './ai-credits-rollout';
import * as bridgeMod from './ai-credits-plan-bridge';
import * as usageMod from './usage';

// Mock dependencies
vi.mock('./credits', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./credits')>();
  return {
    ...actual,
    estimateCredits: vi.fn(),
    reserveCredits: vi.fn(),
    commitCredits: vi.fn(),
    refundCredits: vi.fn(),
  };
});
vi.mock('./ai-credits-rollout');
vi.mock('./ai-credits-plan-bridge');
vi.mock('./usage', () => ({
  assertWithinPlanLimit: vi.fn(),
  recordUsageEvent: vi.fn(),
}));

describe('runWithAiCredits', () => {
  let executeMock: ReturnType<typeof vi.fn>;
  let defaultInput: any;

  const defaultReservation = {
    ok: true,
    idempotent: false,
    reservationId: 'res-123',
    estimatedCredits: 10,
    balanceAfter: 90,
    expiresAt: new Date().toISOString(),
    lotsUsed: 1,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    executeMock = vi.fn().mockResolvedValue('success');
    defaultInput = {
      userId: 'user123',
      operationType: 'test-operation',
      legacyEventType: 'test-legacy',
      execute: executeMock,
    };
  });

  describe('when AI credits enforcement is DISABLED', () => {
    beforeEach(() => {
      vi.mocked(rolloutMod.isAiCreditsEnforcementEnabled).mockReturnValue(false);
    });

    it('falls back to legacy usage system', async () => {
      vi.mocked(usageMod.assertWithinPlanLimit).mockResolvedValue(true);

      const result = await runWithAiCredits(defaultInput);

      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
      expect(usageMod.assertWithinPlanLimit).toHaveBeenCalledWith(defaultInput.userId, defaultInput.legacyEventType, 1);
      expect(executeMock).toHaveBeenCalled();
      expect(usageMod.recordUsageEvent).toHaveBeenCalledWith(defaultInput.userId, defaultInput.legacyEventType, 1);
    });

    it('throws error if legacy plan limit is reached', async () => {
      vi.mocked(usageMod.assertWithinPlanLimit).mockResolvedValue(false);

      await expect(runWithAiCredits(defaultInput)).rejects.toThrow(
        'Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan.'
      );
      expect(executeMock).not.toHaveBeenCalled();
    });
  });

  describe('when AI credits enforcement is ENABLED', () => {
    beforeEach(() => {
      vi.mocked(rolloutMod.isAiCreditsEnforcementEnabled).mockReturnValue(true);
    });

    it('falls back to legacy if ensureMonthlyCreditsForUser fails', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: false, enabled: true });
      vi.mocked(usageMod.assertWithinPlanLimit).mockResolvedValue(true);

      const result = await runWithAiCredits(defaultInput);

      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
      expect(usageMod.assertWithinPlanLimit).toHaveBeenCalled();
      expect(executeMock).toHaveBeenCalled();
    });

    it('handles successful reservation, execution, and commit', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });

      // Phase 1 mocks
      vi.mocked(creditsMod.estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as any);
      vi.mocked(creditsMod.reserveCredits).mockResolvedValue(defaultReservation);

      // Phase 3 mocks
      vi.mocked(creditsMod.commitCredits).mockResolvedValue({
        ok: true,
        idempotent: false,
        reservationId: 'res-123',
        estimatedCredits: 10,
        finalCredits: 10,
        refunded: 0,
        balanceAfter: 90,
      });

      const result = await runWithAiCredits(defaultInput);

      expect(result).toEqual({
        result: 'success',
        credits: {
          engine: 'credits',
          reservationId: 'res-123',
          estimatedCredits: 10,
          finalCredits: 10,
          balanceAfter: 90,
        },
      });

      expect(creditsMod.estimateCredits).toHaveBeenCalledWith(defaultInput.operationType, 'standard');
      expect(creditsMod.reserveCredits).toHaveBeenCalledWith({
        userId: defaultInput.userId,
        operationType: defaultInput.operationType,
        estimatedCredits: 10,
        mode: 'standard',
        metadata: undefined,
      });
      expect(executeMock).toHaveBeenCalled();
      expect(creditsMod.commitCredits).toHaveBeenCalledWith({ reservationId: 'res-123' });
    });

    it('handles INSUFFICIENT_CREDITS error by throwing a specific error message', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });

      const creditError = new creditsMod.CreditError('INSUFFICIENT_CREDITS', 'Not enough credits');
      vi.mocked(creditsMod.estimateCredits).mockRejectedValue(creditError);

      await expect(runWithAiCredits(defaultInput)).rejects.toThrow(
        'No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA.'
      );

      expect(executeMock).not.toHaveBeenCalled();
    });

    it('falls back to legacy if credit engine is unavailable', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(usageMod.assertWithinPlanLimit).mockResolvedValue(true);

      const creditError = new creditsMod.CreditError('CREDIT_ENGINE_UNAVAILABLE', 'Engine unavailable');
      vi.mocked(creditsMod.estimateCredits).mockRejectedValue(creditError);

      const result = await runWithAiCredits(defaultInput);

      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
      expect(executeMock).toHaveBeenCalled();
    });

    it('surfaces other CreditErrors', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });

      const creditError = new creditsMod.CreditError('INVALID_OPERATION_TYPE', 'Bad type');
      vi.mocked(creditsMod.estimateCredits).mockRejectedValue(creditError);

      await expect(runWithAiCredits(defaultInput)).rejects.toThrow(
        'No pudimos validar tus Créditos IA en este momento. Intenta nuevamente.'
      );
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('refunds credits if AI execution fails', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(creditsMod.estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as any);
      vi.mocked(creditsMod.reserveCredits).mockResolvedValue(defaultReservation);

      const executeError = new Error('AI execution failed');
      const failingExecute = vi.fn().mockRejectedValue(executeError);

      await expect(runWithAiCredits({ ...defaultInput, execute: failingExecute })).rejects.toThrow('AI execution failed');

      expect(failingExecute).toHaveBeenCalled();
      expect(creditsMod.refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'generation_failed',
        metadata: { operationType: defaultInput.operationType },
      });
      expect(creditsMod.commitCredits).not.toHaveBeenCalled();
    });

    it('refunds credits and throws if commit fails', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(creditsMod.estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as any);
      vi.mocked(creditsMod.reserveCredits).mockResolvedValue(defaultReservation);

      const commitError = new Error('Commit failed');
      vi.mocked(creditsMod.commitCredits).mockRejectedValue(commitError);

      await expect(runWithAiCredits(defaultInput)).rejects.toThrow(
        'La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente.'
      );

      expect(executeMock).toHaveBeenCalled();
      expect(creditsMod.commitCredits).toHaveBeenCalled();
      expect(creditsMod.refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'commit_failed',
        metadata: { operationType: defaultInput.operationType },
      });
    });

    it('throws catastrophic error if both commit and refund fail', async () => {
      vi.mocked(bridgeMod.ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(creditsMod.estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as any);
      vi.mocked(creditsMod.reserveCredits).mockResolvedValue(defaultReservation);

      vi.mocked(creditsMod.commitCredits).mockRejectedValue(new Error('Commit failed'));
      vi.mocked(creditsMod.refundCredits).mockRejectedValue(new Error('Refund failed'));

      await expect(runWithAiCredits(defaultInput)).rejects.toThrow(
        'La generación terminó, pero no pudimos cerrar correctamente el uso de Créditos IA. Intenta nuevamente o contacta soporte.'
      );
    });
  });
});
