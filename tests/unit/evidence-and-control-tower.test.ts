import { describe, it, expect } from 'vitest';
import {
  createEvidenceItem,
  filterEvidenceForAudience,
  computePortfolioSummary,
  compileStudentPortfolio,
  evaluateProgressAlerts,
  createEvidenceExportRequest,
} from '../../src/lib/evidence/evidence-center-service';
import type {
  EvidenceItem,
  EvidenceVisibility,
} from '../../src/lib/evidence/evidence-center-types';
import {
  hasPanelAccess,
  compileControlTowerMetrics,
  evaluateBudgetAlert,
  createControlTowerAuditEntry,
  compileSchoolMetrics,
} from '../../src/lib/control-tower/control-tower-service';
import type {
  ControlTowerPanel,
  BudgetRecord,
} from '../../src/lib/control-tower/control-tower-types';

describe('Evidence Center Service (§182, REUSE_MAP #8)', () => {
  const sampleVisibility: EvidenceVisibility = {
    teacher: true,
    utp: true,
    leadership: true,
    family: true,
    student: true,
  };

  it('creates an immutable evidence item with required fields', () => {
    const item = createEvidenceItem({
      tenant_id: 'ten_school_01',
      student_id: 'stu_101',
      course_id: 'crs_math_8b',
      teacher_id: 'tch_gonzalez',
      evidence_type: 'ASSESSMENT_RESULT',
      title: 'Prueba Parcial Álgebra',
      content: {
        score: 6.2,
        max_score: 7.0,
        percentage: 88.5,
        achievement_level: 'ACHIEVED',
      },
      curriculum_alignment: {
        oa_ids: ['OA01', 'OA03'],
        skill_ids: ['RESOLVER_PROBLEMAS'],
        indicator_ids: ['IND01'],
      },
      privacy_level: 'STANDARD',
      visibility: sampleVisibility,
      attachments: [],
    });

    expect(item.evidence_id).toMatch(/^evi_/);
    expect(item.title).toBe('Prueba Parcial Álgebra');
    expect(item.content.percentage).toBe(88.5);
    expect(item.curriculum_alignment?.oa_ids).toContain('OA01');
    expect(Object.isFrozen(item)).toBe(true);
  });

  it('filters sensitive narrative when viewed by UTP or family', () => {
    const sensitiveItem = createEvidenceItem({
      tenant_id: 'ten_school_01',
      student_id: 'stu_101',
      course_id: 'crs_math_8b',
      teacher_id: 'tch_gonzalez',
      evidence_type: 'BEHAVIORAL_NOTE',
      title: 'Nota de observación conductual en aula',
      content: {
        achievement_level: 'DEVELOPING',
        narrative: 'El alumno manifiesta frustración y abandona la tarea tras 10 minutos.',
      },
      privacy_level: 'SENSITIVE',
      visibility: {
        teacher: true,
        utp: true,
        leadership: true,
        family: false,
        student: false,
      },
      attachments: [],
    });

    // Teacher has full access
    const teacherView = filterEvidenceForAudience(sensitiveItem, 'TEACHER');
    expect(teacherView).toBeDefined();
    expect(teacherView?.content?.narrative).toContain('frustración');

    // UTP view has sensitive narrative redacted
    const utpView = filterEvidenceForAudience(sensitiveItem, 'UTP');
    expect(utpView).toBeDefined();
    expect(utpView?.content?.narrative).toContain('restringido a docente');

    // Family view is null because family visibility is false and privacy is SENSITIVE
    const familyView = filterEvidenceForAudience(sensitiveItem, 'FAMILY');
    expect(familyView).toBeNull();
  });

  it('computes portfolio summaries and detects trends', () => {
    const items: EvidenceItem[] = [
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_101',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Quiz 1',
        content: { percentage: 45 },
        curriculum_alignment: { oa_ids: ['OA01'], skill_ids: [], indicator_ids: [] },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_101',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Quiz 2',
        content: { percentage: 50 },
        curriculum_alignment: { oa_ids: ['OA02'], skill_ids: [], indicator_ids: [] },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_101',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Quiz 3',
        content: { percentage: 75 },
        curriculum_alignment: { oa_ids: ['OA03'], skill_ids: [], indicator_ids: [] },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_101',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Quiz 4',
        content: { percentage: 85 },
        curriculum_alignment: { oa_ids: ['OA04'], skill_ids: [], indicator_ids: [] },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
    ];

    const portfolio = compileStudentPortfolio({
      tenant_id: 'ten_school_01',
      student_id: 'stu_101',
      course_id: 'crs_math_8b',
      academic_year: 2026,
      items,
      totalCurriculumOas: 6,
    });

    expect(portfolio.summary.total_items).toBe(4);
    expect(portfolio.summary.oa_coverage_count).toBe(4);
    expect(portfolio.summary.oa_gap_count).toBe(2);
    expect(portfolio.summary.average_score).toBe(63.8);
    expect(portfolio.summary.trend).toBe('IMPROVING');
  });

  it('evaluates progress alerts for declining and breakthrough trajectories', () => {
    const decliningItems: EvidenceItem[] = [
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_102',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Evaluación 1',
        content: { percentage: 70 },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_102',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Evaluación 2',
        content: { percentage: 55 },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: 'ten_school_01',
        student_id: 'stu_102',
        course_id: 'crs_math_8b',
        teacher_id: 'tch_gonzalez',
        evidence_type: 'ASSESSMENT_RESULT',
        title: 'Evaluación 3',
        content: { percentage: 40 },
        privacy_level: 'STANDARD',
        visibility: sampleVisibility,
        attachments: [],
      }),
    ];

    const decliningPortfolio = compileStudentPortfolio({
      tenant_id: 'ten_school_01',
      student_id: 'stu_102',
      course_id: 'crs_math_8b',
      academic_year: 2026,
      items: decliningItems,
      totalCurriculumOas: 10,
    });

    const alerts = evaluateProgressAlerts(decliningPortfolio, decliningItems);
    expect(alerts.some((a) => a.alert_type === 'DECLINING_PERFORMANCE')).toBe(true);
    expect(alerts.some((a) => a.alert_type === 'MISSING_EVIDENCE')).toBe(true);
  });

  it('creates verified export requests with expiration dates', () => {
    const exportReq = createEvidenceExportRequest({
      tenant_id: 'ten_school_01',
      requester_id: 'usr_director',
      requester_role: 'DIRECTOR',
      scope: { scope_type: 'COURSE', course_ids: ['crs_math_8b'] },
      format: 'PDF',
      max_privacy_level: 'STANDARD',
      expires_in_hours: 48,
    });

    expect(exportReq.export_id).toMatch(/^exp_/);
    expect(exportReq.status).toBe('READY');
    expect(exportReq.download_url).toContain(exportReq.export_id);
    expect(new Date(exportReq.expires_at!).getTime()).toBeGreaterThan(Date.now());
  });
});

describe('Control Tower Service (§201–202, REUSE_MAP #10)', () => {
  it('enforces role-based hierarchy for panel access', () => {
    const directorPanel: ControlTowerPanel = {
      panel_id: 'panel_leadership_kpis',
      name: 'Panel Directivo Estratégico',
      description: 'Vista institucional completa',
      minimum_role: 'DIRECTOR',
      metrics: [],
      shows_individual_data: false,
      shows_student_pii: false,
    };

    const utpPanel: ControlTowerPanel = {
      panel_id: 'panel_utp_academic',
      name: 'Panel de Gestión Curricular',
      description: 'Supervisión de cobertura',
      minimum_role: 'UTP',
      metrics: [],
      shows_individual_data: true,
      shows_student_pii: false,
    };

    // Platform Admin & Director have access to Director panel
    expect(hasPanelAccess('PLATFORM_ADMIN', directorPanel)).toBe(true);
    expect(hasPanelAccess('NETWORK_ADMIN', directorPanel)).toBe(true);
    expect(hasPanelAccess('DIRECTOR', directorPanel)).toBe(true);

    // UTP and Teacher do NOT have access to Director panel
    expect(hasPanelAccess('UTP', directorPanel)).toBe(false);
    expect(hasPanelAccess('TEACHER', directorPanel)).toBe(false);

    // UTP has access to UTP panel
    expect(hasPanelAccess('UTP', utpPanel)).toBe(true);
    expect(hasPanelAccess('TEACHER', utpPanel)).toBe(false);
  });

  it('compiles institutional metrics and enforces non-negative verified time saved', () => {
    const metrics = compileControlTowerMetrics({
      tenant_id: 'ten_school_01',
      total_teachers: 50,
      active_teachers: 42,
      total_students: 1200,
      active_students: 1150,
      verified_hours_saved: 128.5,
      previous_hours_saved: 95.0,
      total_flows_executed: 340,
      students_at_risk_count: 8,
      unacknowledged_alerts_count: 2,
      budget_allocated: 5000,
      budget_consumed: 3750,
      consent_coverage_percent: 98.2,
    });

    const adoption = metrics.find((m) => m.metric_id === 'ct_m_adopt_teachers');
    expect(adoption?.current_value).toBe(84.0);

    const timeSaved = metrics.find((m) => m.metric_id === 'ct_m_time_saved_verified');
    expect(timeSaved?.current_value).toBe(128.5);
    expect(timeSaved?.trend).toBe('UP');

    const cost = metrics.find((m) => m.metric_id === 'ct_m_cost_budget_pct');
    expect(cost?.current_value).toBe(75.0);

    expect(() =>
      compileControlTowerMetrics({
        tenant_id: 'ten_school_01',
        total_teachers: 50,
        active_teachers: 42,
        total_students: 1200,
        active_students: 1150,
        verified_hours_saved: -10,
        total_flows_executed: 340,
        students_at_risk_count: 8,
        unacknowledged_alerts_count: 2,
        budget_allocated: 5000,
        budget_consumed: 3750,
        consent_coverage_percent: 98.2,
      })
    ).toThrow(/Verified hours saved cannot be negative/);
  });

  it('evaluates budget alert thresholds correctly', () => {
    const normalBudget: BudgetRecord = {
      budget_id: 'bg_01',
      tenant_id: 'ten_school_01',
      category: 'AI_USAGE',
      allocated_amount: 1000,
      consumed_amount: 500,
      period_start: '2026-03-01',
      period_end: '2026-03-31',
      alert_threshold_percent: 80,
      alert_triggered: false,
    };

    const warningBudget: BudgetRecord = {
      ...normalBudget,
      consumed_amount: 850,
    };

    const exceededBudget: BudgetRecord = {
      ...normalBudget,
      consumed_amount: 1050,
    };

    expect(evaluateBudgetAlert(normalBudget).status).toBe('NORMAL');
    expect(evaluateBudgetAlert(normalBudget).alert_triggered).toBe(false);

    expect(evaluateBudgetAlert(warningBudget).status).toBe('WARNING');
    expect(evaluateBudgetAlert(warningBudget).alert_triggered).toBe(true);

    expect(evaluateBudgetAlert(exceededBudget).status).toBe('EXCEEDED');
    expect(evaluateBudgetAlert(exceededBudget).alert_triggered).toBe(true);
  });

  it('creates audit entries and aggregates school metrics', () => {
    const audit = createControlTowerAuditEntry({
      tenant_id: 'ten_school_01',
      actor_id: 'usr_director',
      actor_role: 'DIRECTOR',
      action: 'VIEWED_DASHBOARD',
      target_type: 'PANEL',
      target_id: 'panel_leadership_kpis',
      detail: 'Acceso a métricas de red institucional',
    });

    expect(audit.audit_id).toMatch(/^aud_/);
    expect(audit.action).toBe('VIEWED_DASHBOARD');

    const schoolMetrics = compileSchoolMetrics({
      school_id: 'sch_santiago_01',
      school_name: 'Colegio San Agustín',
      tenant_id: 'ten_school_01',
      period: '2026-Q1',
      total_teachers: 35,
      active_teachers: 32,
      total_students: 850,
      active_students: 820,
      total_flows_executed: 210,
      total_messages_sent: 1450,
      total_assessments_graded: 95,
      verified_hours_saved: 78.4,
    });

    expect(schoolMetrics.school_name).toBe('Colegio San Agustín');
    expect(schoolMetrics.estimated_hours_saved).toBe(78.4);
    expect(schoolMetrics.active_teachers).toBe(32);
  });
});
