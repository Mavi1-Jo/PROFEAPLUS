import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runWithAiCredits } from './ai-credit-guard';
import type { CreditReservationResult, CreditCommitResult, CreditRefundResult, CreditEstimate } from './credits';
import { estimateCredits, reserveCredits, commitCredits, refundCredits, CreditError } from './credits';
import { isAiCreditsEnforcementEnabled } from './ai-credits-rollout';
import { ensureMonthlyCreditsForUser } from './ai-credits-plan-bridge';
import { assertWithinPlanLimit, recordUsageEvent } from './usage';

vi.mock('./credits', () => ({
  CreditError: class CreditError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
  estimateCredits: vi.fn(),
  reserveCredits: vi.fn(),
  commitCredits: vi.fn(),
  refundCredits: vi.fn(),
}));

vi.mock('./usage', () => ({
  assertWithinPlanLimit: vi.fn(),
  recordUsageEvent: vi.fn(),
}));

vi.mock('./ai-credits-rollout', () => ({
  isAiCreditsEnforcementEnabled: vi.fn(),
}));

vi.mock('./ai-credits-plan-bridge', () => ({
  ensureMonthlyCreditsForUser: vi.fn(),
}));

describe('runWithAiCredits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Legacy Fallback (isAiCreditsEnforcementEnabled = false)', () => {
    it('falls back to legacy when enforcement is disabled', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(false);
      vi.mocked(assertWithinPlanLimit).mockResolvedValue(true);
      const execute = vi.fn().mockResolvedValue('success');

      const result = await runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      });

      expect(isAiCreditsEnforcementEnabled).toHaveBeenCalled();
      expect(assertWithinPlanLimit).toHaveBeenCalledWith('test-user', 'test-legacy', 1);
      expect(execute).toHaveBeenCalled();
      expect(recordUsageEvent).toHaveBeenCalledWith('test-user', 'test-legacy', 1);
      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
    });

    it('throws error when assertWithinPlanLimit fails for legacy fallback', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(false);
      vi.mocked(assertWithinPlanLimit).mockResolvedValue(false);
      const execute = vi.fn().mockResolvedValue('success');

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan.');

      expect(isAiCreditsEnforcementEnabled).toHaveBeenCalled();
      expect(assertWithinPlanLimit).toHaveBeenCalledWith('test-user', 'test-legacy', 1);
      expect(execute).not.toHaveBeenCalled();
      expect(recordUsageEvent).not.toHaveBeenCalled();
    });
  });

  describe('Legacy Fallback (ensureMonthlyCreditsForUser ok = false)', () => {
    it('falls back to legacy when ensureMonthlyCreditsForUser is not ok', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: false, reason: 'test-reason', enabled: true });
      vi.mocked(assertWithinPlanLimit).mockResolvedValue(true);
      const execute = vi.fn().mockResolvedValue('success');

      const result = await runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      });

      expect(isAiCreditsEnforcementEnabled).toHaveBeenCalled();
      expect(ensureMonthlyCreditsForUser).toHaveBeenCalledWith('test-user');
      expect(assertWithinPlanLimit).toHaveBeenCalledWith('test-user', 'test-legacy', 1);
      expect(execute).toHaveBeenCalled();
      expect(recordUsageEvent).toHaveBeenCalledWith('test-user', 'test-legacy', 1);
      expect(result).toEqual({ result: 'success', credits: { engine: 'legacy' } });
    });
  });

  describe('Credit Engine Success Flow', () => {
    it('executes full cycle successfully (estimate -> reserve -> execute -> commit)', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockResolvedValue({ reservationId: 'res-123', estimatedCredits: 10 } as CreditReservationResult);
      vi.mocked(commitCredits).mockResolvedValue({ finalCredits: 10, balanceAfter: 90 } as CreditCommitResult);
      const execute = vi.fn().mockResolvedValue('ai-result');

      const result = await runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        mode: 'standard',
        execute,
      });

      expect(ensureMonthlyCreditsForUser).toHaveBeenCalledWith('test-user');
      expect(estimateCredits).toHaveBeenCalledWith('test-op', 'standard');
      expect(reserveCredits).toHaveBeenCalledWith({
        userId: 'test-user',
        operationType: 'test-op',
        estimatedCredits: 10,
        mode: 'standard',
        metadata: undefined,
      });
      expect(execute).toHaveBeenCalled();
      expect(commitCredits).toHaveBeenCalledWith({ reservationId: 'res-123' });
      expect(refundCredits).not.toHaveBeenCalled();

      expect(result).toEqual({
        result: 'ai-result',
        credits: {
          engine: 'credits',
          reservationId: 'res-123',
          estimatedCredits: 10,
          finalCredits: 10,
          balanceAfter: 90,
        },
      });
    });
  });

  describe('Credit Engine Error Handling', () => {
    it('throws INSUFFICIENT_CREDITS error correctly', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockRejectedValue(new CreditError('INSUFFICIENT_CREDITS', 'msg'));
      const execute = vi.fn();

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('No tienes Créditos IA suficientes para esta operación.');

      expect(execute).not.toHaveBeenCalled();
    });

    it('falls back to legacy when credit engine is unavailable during reserve', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockRejectedValue(new CreditError('CREDIT_ENGINE_UNAVAILABLE', 'msg'));
      vi.mocked(assertWithinPlanLimit).mockResolvedValue(true);
      const execute = vi.fn().mockResolvedValue('success-legacy');

      const result = await runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      });

      expect(execute).toHaveBeenCalled();
      expect(result).toEqual({ result: 'success-legacy', credits: { engine: 'legacy' } });
    });

    it('throws generic error for other credit errors during reserve', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockRejectedValue(new CreditError('INVALID_OPERATION_TYPE', 'msg'));
      const execute = vi.fn();

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('No pudimos validar tus Créditos IA en este momento. Intenta nuevamente.');

      expect(execute).not.toHaveBeenCalled();
    });

    it('throws original error if not CreditError during reserve', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockRejectedValue(new Error('Random network error'));
      const execute = vi.fn();

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('Random network error');
    });

    it('refunds credits if AI execution fails and rethrows', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockResolvedValue({ reservationId: 'res-123' } as CreditReservationResult);
      const execute = vi.fn().mockRejectedValue(new Error('AI failed'));

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        metadata: { extra: 1 },
        execute,
      })).rejects.toThrow('AI failed');

      expect(refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'generation_failed',
        metadata: { operationType: 'test-op', extra: 1 },
      });
      expect(commitCredits).not.toHaveBeenCalled();
    });

    it('handles refund failure gracefully during AI execution error', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockResolvedValue({ reservationId: 'res-123' } as CreditReservationResult);
      vi.mocked(refundCredits).mockRejectedValue(new Error('Refund failed'));
      const execute = vi.fn().mockRejectedValue(new Error('AI failed'));

      // The original AI error should still be thrown
      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('AI failed');

      expect(refundCredits).toHaveBeenCalled();
    });

    it('attempts to refund and throws specific error if commit fails', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockResolvedValue({ reservationId: 'res-123' } as CreditReservationResult);
      vi.mocked(commitCredits).mockRejectedValue(new Error('Commit failed'));
      vi.mocked(refundCredits).mockResolvedValue({ ok: true } as CreditRefundResult);
      const execute = vi.fn().mockResolvedValue('success');

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente.');

      expect(execute).toHaveBeenCalled();
      expect(refundCredits).toHaveBeenCalledWith({
        reservationId: 'res-123',
        reason: 'commit_failed',
        metadata: { operationType: 'test-op' },
      });
    });

    it('throws distinct error if commit fails AND refund fails', async () => {
      vi.mocked(isAiCreditsEnforcementEnabled).mockReturnValue(true);
      vi.mocked(ensureMonthlyCreditsForUser).mockResolvedValue({ ok: true, enabled: true });
      vi.mocked(estimateCredits).mockResolvedValue({ creditsEstimate: 10 } as unknown as CreditEstimate);
      vi.mocked(reserveCredits).mockResolvedValue({ reservationId: 'res-123' } as CreditReservationResult);
      vi.mocked(commitCredits).mockRejectedValue(new Error('Commit failed'));
      vi.mocked(refundCredits).mockRejectedValue(new Error('Refund failed'));
      const execute = vi.fn().mockResolvedValue('success');

      await expect(runWithAiCredits({
        userId: 'test-user',
        operationType: 'test-op',
        legacyEventType: 'test-legacy',
        execute,
      })).rejects.toThrow('La generación terminó, pero no pudimos cerrar correctamente el uso de Créditos IA. Intenta nuevamente o contacta soporte.');

      expect(execute).toHaveBeenCalled();
      expect(refundCredits).toHaveBeenCalled();
    });
  });
});
