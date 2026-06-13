import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runWithAiCredits } from '../ai-credit-guard';
import * as creditsMod from '@/lib/credits';

vi.mock('@/lib/credits', () => {
  return {
    estimateCredits: vi.fn(),
    reserveCredits: vi.fn(),
    commitCredits: vi.fn(),
    refundCredits: vi.fn(),
    CreditError: class CreditError extends Error {
      code: string;
      constructor(code: string, message: string) {
        super(message);
        this.code = code;
        this.name = 'CreditError';
      }
    }
  };
});

vi.mock('@/lib/usage', () => ({
  assertWithinPlanLimit: vi.fn(() => Promise.resolve(true)),
  recordUsageEvent: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/lib/ai-credits-rollout', () => ({
  isAiCreditsEnforcementEnabled: vi.fn(() => true),
}));

vi.mock('@/lib/ai-credits-plan-bridge', () => ({
  ensureMonthlyCreditsForUser: vi.fn(() => Promise.resolve({ ok: true })),
}));

describe('runWithAiCredits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should reserve credits, execute task, and commit credits successfully', async () => {
    vi.mocked(creditsMod.estimateCredits).mockResolvedValue({
      operationType: 'test',
      displayName: 'Test',
      module: 'Test',
      creditsEstimate: 10,
      creditsMin: 10,
      creditsMax: 10,
      requiresConfirmation: false,
      hasAhorroMode: false,
      ahorroEstimate: null,
      hasCompletoMode: false,
      completoEstimate: null,
      mode: 'standard',
      modelTier: 'standard'
    });
    vi.mocked(creditsMod.reserveCredits).mockResolvedValue({
      ok: true,
      idempotent: false,
      reservationId: 'res-123',
      estimatedCredits: 10,
      balanceAfter: 90,
      expiresAt: '2023-01-01T00:00:00.000Z',
      lotsUsed: 1
    });
    vi.mocked(creditsMod.commitCredits).mockResolvedValue({
      ok: true,
      idempotent: false,
      reservationId: 'res-123',
      estimatedCredits: 10,
      finalCredits: 10,
      refunded: 0,
      balanceAfter: 90
    });

    const mockExecute = vi.fn().mockResolvedValue('success result');

    const res = await runWithAiCredits({
      userId: 'user-1',
      operationType: 'test-operation',
      legacyEventType: 'test-legacy',
      execute: mockExecute,
      metadata: { foo: 'bar' }
    });

    expect(res.result).toBe('success result');
    expect(res.credits.reservationId).toBe('res-123');
    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(creditsMod.commitCredits).toHaveBeenCalledTimes(1);
    expect(creditsMod.commitCredits).toHaveBeenCalledWith({ reservationId: 'res-123' });
    expect(creditsMod.refundCredits).not.toHaveBeenCalled();
  });

  it('should refund credits when AI execution throws an error', async () => {
    vi.mocked(creditsMod.estimateCredits).mockResolvedValue({
      operationType: 'test',
      displayName: 'Test',
      module: 'Test',
      creditsEstimate: 10,
      creditsMin: 10,
      creditsMax: 10,
      requiresConfirmation: false,
      hasAhorroMode: false,
      ahorroEstimate: null,
      hasCompletoMode: false,
      completoEstimate: null,
      mode: 'standard',
      modelTier: 'standard'
    });
    vi.mocked(creditsMod.reserveCredits).mockResolvedValue({
      ok: true,
      idempotent: false,
      reservationId: 'res-123',
      estimatedCredits: 10,
      balanceAfter: 90,
      expiresAt: '2023-01-01T00:00:00.000Z',
      lotsUsed: 1
    });

    const mockExecute = vi.fn().mockRejectedValue(new Error('AI generation failed'));

    await expect(
      runWithAiCredits({
        userId: 'user-1',
        operationType: 'test-operation',
        legacyEventType: 'test-legacy',
        execute: mockExecute,
        metadata: { foo: 'bar' }
      })
    ).rejects.toThrow('AI generation failed');

    // Verify refund was called with correct parameters
    expect(creditsMod.refundCredits).toHaveBeenCalledTimes(1);
    expect(creditsMod.refundCredits).toHaveBeenCalledWith({
      reservationId: 'res-123',
      reason: 'generation_failed',
      metadata: {
        operationType: 'test-operation',
        foo: 'bar'
      }
    });
    expect(creditsMod.commitCredits).not.toHaveBeenCalled();
  });
});
