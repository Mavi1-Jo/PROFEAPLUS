/**
 * PROFE A+ — Impact Engine Unit Tests
 * Tests runtime capabilities:
 * - Evidence-backed time savings calculation (no invented hours constraint)
 * - KPI01–KPI12 calculations
 * - Impact dashboard summary generation
 */

import { describe, it, expect } from 'vitest';
import {
  recordTimeSavedEvidence,
  computeTimeSavedKpi,
  computeKpiMeasurement,
  generateDashboardSummary,
} from '../../src/lib/impact/impact-engine-service';
import type { TimeSavedEvidence, ImpactDashboard } from '../../src/lib/impact/impact-engine-types';

describe('Impact Engine Service', () => {
  describe('Time Saved Evidence & "No Invented Hours" Invariant (§184, SRC09.KPI04.DEF)', () => {
    it('should compute saved minutes accurately when actual < baseline', () => {
      const evidence = recordTimeSavedEvidence({
        tenant_id: 'tenant_1',
        teacher_id: 'tch_1',
        period: '2026-W38',
        activity_type: 'PLANNING_PREPARATION',
        baseline_minutes: 120, // 2 hours manual
        actual_minutes: 30,    // 30 mins with platform
        baseline_source: 'MEASURED_BASELINE',
      });

      expect(evidence.saved_minutes).toBe(90);
      expect(evidence.is_estimate).toBe(false);
    });

    it('should reject invalid evidence where actual time exceeds baseline', () => {
      expect(() => {
        recordTimeSavedEvidence({
          tenant_id: 'tenant_1',
          teacher_id: 'tch_1',
          period: '2026-W38',
          activity_type: 'EVALUATION_GRADING',
          baseline_minutes: 60,
          actual_minutes: 90, // Actual > baseline is invalid
          baseline_source: 'TEACHER_SELF_REPORT',
        });
      }).toThrow(/Invalid time saved calculation/);
    });

    it('should compute KPI04 accurately from aggregate evidence records', () => {
      const records: TimeSavedEvidence[] = [
        {
          evidence_id: 'ev_1',
          tenant_id: 'tenant_1',
          teacher_id: 'tch_1',
          period: '2026-W38',
          activity_type: 'PLANNING',
          baseline_minutes: 120,
          actual_minutes: 30,
          saved_minutes: 90,
          baseline_source: 'MEASURED_BASELINE',
          is_estimate: false,
        },
        {
          evidence_id: 'ev_2',
          tenant_id: 'tenant_1',
          teacher_id: 'tch_1',
          period: '2026-W38',
          activity_type: 'GRADING',
          baseline_minutes: 90,
          actual_minutes: 30,
          saved_minutes: 60,
          baseline_source: 'TEACHER_SELF_REPORT',
          is_estimate: true,
        },
      ];

      // Total saved minutes = 90 + 60 = 150 mins = 2.5 hours
      const kpi = computeTimeSavedKpi(records, 'tenant_1', '2026-09-14', '2026-09-20');
      expect(kpi.kpi_id).toBe('KPI04');
      expect(kpi.value).toBe(2.5);
      expect(kpi.confidence).toBe('HIGH');
    });
  });

  describe('KPI Snapshot Computations (KPI01–KPI12)', () => {
    it('should compute KPI01 (Teacher Activation %) correctly', () => {
      const res = computeKpiMeasurement(
        'KPI01',
        { active_teachers: 45, total_teachers: 50 },
        'tenant_1',
        '2026-09-01',
        '2026-09-30',
      );
      expect(res.value).toBe(90);
    });

    it('should compute KPI02 (WAU/MAU ratio) correctly', () => {
      const res = computeKpiMeasurement(
        'KPI02',
        { weekly_active_teachers: 35, monthly_active_teachers: 50 },
        'tenant_1',
        '2026-09-14',
        '2026-09-20',
      );
      expect(res.value).toBe(0.7);
    });

    it('should compute KPI12 (Human Intervention Rate %) correctly', () => {
      const res = computeKpiMeasurement(
        'KPI12',
        { manual_interventions_count: 15, total_ai_outputs: 100 },
        'tenant_1',
        '2026-09-01',
        '2026-09-30',
      );
      expect(res.value).toBe(15);
    });
  });

  describe('Impact Dashboard Summary', () => {
    it('should assemble summary cards matching dashboard audience', () => {
      const dashboard: ImpactDashboard = {
        dashboard_id: 'dash_leadership',
        tenant_id: 'tenant_1',
        name: 'Panel Directivo de Impacto',
        kpi_ids: ['KPI01', 'KPI04', 'KPI12'],
        audience: 'LEADERSHIP',
        default_period: 'MONTH',
        show_comparison: true,
        created_at: new Date().toISOString(),
      };

      const measurements = [
        computeKpiMeasurement('KPI01', { active_teachers: 40, total_teachers: 50 }, 'tenant_1', '2026-09-01', '2026-09-30'),
        computeKpiMeasurement('KPI12', { manual_interventions_count: 10, total_ai_outputs: 100 }, 'tenant_1', '2026-09-01', '2026-09-30'),
      ];

      const summary = generateDashboardSummary(dashboard, measurements);
      expect(summary.dashboard_id).toBe('dash_leadership');
      expect(summary.audience).toBe('LEADERSHIP');
      expect(summary.cards.length).toBe(3);
      expect(summary.cards.find((c) => c.kpi_id === 'KPI01')?.current_value).toBe(80);
      expect(summary.cards.find((c) => c.kpi_id === 'KPI12')?.current_value).toBe(10);
    });
  });
});
