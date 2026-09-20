/**
 * PROFE A+ — Early Warning Multi-Factor Engine Unit Tests
 * Tests runtime capabilities:
 * - Multi-factor composite risk scoring
 * - Multi-factor gating invariant (single-factor cannot trigger MF09 alert)
 * - Risk level classification
 * - Formative intervention lifecycle and milestone completion
 */

import { describe, it, expect } from 'vitest';
import {
  computeCompositeRiskScore,
  createFormativeIntervention,
  completeInterventionMilestone,
} from '../../src/lib/early-warning/early-warning-service';
import type { RiskSignal } from '../../src/lib/early-warning/early-warning-types';

describe('Early Warning Multi-Factor Service', () => {
  const baseSignal = (source: RiskSignal['source'], risk_value: number): RiskSignal => ({
    signal_id: `sig_${source}_${Date.now()}`,
    student_id: 'std_test_001',
    course_id: 'course_101',
    source,
    risk_value,
    raw_data: {},
    observed_at: new Date().toISOString(),
    window_start: '2026-09-01T00:00:00Z',
    window_end: '2026-09-20T00:00:00Z',
  });

  describe('Composite Scoring & Multi-Factor Gating Invariant (§180)', () => {
    it('should NOT trigger alert if only a single source exceeds threshold', () => {
      // Academic performance alone is high risk (80), but attendance (20) is normal
      const signals: RiskSignal[] = [
        baseSignal('ACADEMIC_PERFORMANCE', 85),
        baseSignal('ATTENDANCE', 20),
      ];

      const score = computeCompositeRiskScore(signals, {
        alert_threshold: 50,
        min_flagged_sources: 2,
      });

      expect(score.flagged_sources_count).toBe(1);
      // Invariant: Even if composite score is high, single-factor CANNOT trigger alert
      expect(score.exceeds_threshold).toBe(false);
    });

    it('should trigger alert when MULTIPLE sources (>= 2) exceed threshold and composite meets threshold', () => {
      // Both academic performance (80) AND attendance (75) are concerning
      const signals: RiskSignal[] = [
        baseSignal('ACADEMIC_PERFORMANCE', 80),
        baseSignal('ATTENDANCE', 75),
        baseSignal('TASK_COMPLETION', 65),
      ];

      const score = computeCompositeRiskScore(signals, {
        alert_threshold: 60,
        min_flagged_sources: 2,
      });

      expect(score.flagged_sources_count).toBeGreaterThanOrEqual(2);
      expect(score.composite_score).toBeGreaterThanOrEqual(60);
      expect(score.exceeds_threshold).toBe(true);
      expect(['HIGH', 'CRITICAL']).toContain(score.risk_level);
    });

    it('should classify risk levels accurately (LOW, MODERATE, HIGH, CRITICAL)', () => {
      const lowSignals = [baseSignal('ACADEMIC_PERFORMANCE', 15)];
      const lowScore = computeCompositeRiskScore(lowSignals);
      expect(lowScore.risk_level).toBe('LOW');

      const modSignals = [baseSignal('ACADEMIC_PERFORMANCE', 35)];
      const modScore = computeCompositeRiskScore(modSignals);
      expect(modScore.risk_level).toBe('MODERATE');

      const critSignals = [
        baseSignal('ACADEMIC_PERFORMANCE', 90),
        baseSignal('ATTENDANCE', 90),
      ];
      const critScore = computeCompositeRiskScore(critSignals);
      expect(critScore.risk_level).toBe('CRITICAL');
    });
  });

  describe('Formative Intervention Lifecycle', () => {
    it('should create intervention in PLANNED status with initialized milestones', () => {
      const score = computeCompositeRiskScore([
        baseSignal('ACADEMIC_PERFORMANCE', 80),
        baseSignal('ATTENDANCE', 70),
      ]);

      const intervention = createFormativeIntervention({
        risk_score: score,
        created_by: 'teacher_123',
        intervention_type: 'COMBINED',
        plan_description: 'Plan de apoyo pedagógico y contacto familiar',
        initial_milestones: [
          { description: 'Entrevista formativa', target_date: '2026-09-25' },
          { description: 'Guía de reforzamiento', target_date: '2026-10-02' },
        ],
      });

      expect(intervention.status).toBe('PLANNED');
      expect(intervention.milestones.length).toBe(2);
      expect(intervention.milestones[0].completed).toBe(false);
    });

    it('should transition status to IN_PROGRESS when first milestone is completed, and RESOLVED when all are done', () => {
      const score = computeCompositeRiskScore([
        baseSignal('ACADEMIC_PERFORMANCE', 80),
        baseSignal('ATTENDANCE', 70),
      ]);

      const intervention = createFormativeIntervention({
        risk_score: score,
        created_by: 'teacher_123',
        intervention_type: 'ACADEMIC_SUPPORT',
        plan_description: 'Tutoría focalizada',
        initial_milestones: [
          { description: 'Hito 1', target_date: '2026-09-25' },
          { description: 'Hito 2', target_date: '2026-10-02' },
        ],
      });

      const m1Id = intervention.milestones[0].milestone_id;
      const m2Id = intervention.milestones[1].milestone_id;

      // Complete 1st milestone -> IN_PROGRESS
      const step1 = completeInterventionMilestone(intervention, m1Id, 'Entrevista realizada con éxito');
      expect(step1.status).toBe('IN_PROGRESS');
      expect(step1.milestones[0].completed).toBe(true);
      expect(step1.milestones[1].completed).toBe(false);

      // Complete 2nd milestone -> RESOLVED
      const step2 = completeInterventionMilestone(step1, m2Id, 'Guía completada');
      expect(step2.status).toBe('RESOLVED');
      expect(step2.resolved_at).toBeDefined();
    });
  });
});
