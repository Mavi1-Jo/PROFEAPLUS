/**
 * PROFE A+ — Evidence Center Service
 * Per Prompt Maestro v18 §182, REUSE_MAP #8 (Priority: P1)
 *
 * Implements core runtime services for Evidence Center:
 * - Evidence item creation, validation, and audience-based filtering
 * - Student portfolio compilation with trend analysis & OA coverage
 * - Progress alert detection from evidence trajectory
 * - Secure evidence export requests with privacy boundaries
 *
 * Sources:
 *   SRC06.C08: Evidence Center: portfolios, progress, alerts, meetings,
 *              teachers, UTP, families, reports, secure export
 *   SRC06.C08.VALUE: Evidencia lista para decisiones
 *   SRC05.RF06.SEQ: Corrected -> Feedback -> Recovery resources -> New evidence
 *   SRC05.RF08.SEQ: Evidence -> Monthly/quarterly report -> Export
 */

import { randomUUID } from 'node:crypto';
import type {
  EvidenceItem,
  EvidenceType,
  EvidencePrivacyLevel,
  StudentPortfolio,
  PortfolioSummary,
  ProgressAlert,
  ProgressTrend,
  EvidenceViewAudience,
  EvidenceExportRequest,
  EvidenceExportScope,
} from './evidence-center-types';

/**
 * Standard audience access rules.
 */
export const AUDIENCE_PRIVACY_CAP: Record<EvidenceViewAudience, EvidencePrivacyLevel> = {
  TEACHER: 'CONFIDENTIAL',
  UTP: 'SENSITIVE',
  LEADERSHIP: 'STANDARD',
  FAMILY: 'STANDARD',
  STUDENT: 'STANDARD',
};

const PRIVACY_ORDINAL: Record<EvidencePrivacyLevel, number> = {
  STANDARD: 1,
  SENSITIVE: 2,
  CONFIDENTIAL: 3,
};

/**
 * Validates and creates an immutable EvidenceItem.
 */
export function createEvidenceItem(
  input: Omit<EvidenceItem, 'evidence_id' | 'created_at' | 'updated_at'> & {
    evidence_id?: string;
  }
): EvidenceItem {
  if (!input.tenant_id || !input.student_id || !input.course_id || !input.teacher_id) {
    throw new Error('Tenant, student, course, and teacher IDs are required for evidence items.');
  }

  if (!input.title || input.title.trim().length === 0) {
    throw new Error('Evidence item title cannot be empty.');
  }

  const now = new Date().toISOString();
  return Object.freeze({
    evidence_id: input.evidence_id || `evi_${randomUUID()}`,
    tenant_id: input.tenant_id,
    student_id: input.student_id,
    course_id: input.course_id,
    teacher_id: input.teacher_id,
    evidence_type: input.evidence_type,
    title: input.title.trim(),
    content: Object.freeze({ ...input.content }),
    curriculum_alignment: input.curriculum_alignment
      ? {
          oa_ids: [...input.curriculum_alignment.oa_ids],
          skill_ids: [...input.curriculum_alignment.skill_ids],
          indicator_ids: [...input.curriculum_alignment.indicator_ids],
        }
      : undefined,
    source_ref: input.source_ref ? Object.freeze({ ...input.source_ref }) : undefined,
    privacy_level: input.privacy_level,
    visibility: Object.freeze({ ...input.visibility }),
    attachments: input.attachments.map((a) => ({ ...a })),
    created_at: now,
    updated_at: now,
  });
}

/**
 * Filters an evidence item based on audience permissions and visibility flags.
 * Respects strict privacy bounds (§182, Chile Law 21.719 minimisation).
 */
export function filterEvidenceForAudience(
  item: EvidenceItem,
  audience: EvidenceViewAudience
): Partial<EvidenceItem> | null {
  // Check audience visibility flag
  if (audience === 'FAMILY' && !item.visibility.family) return null;
  if (audience === 'STUDENT' && !item.visibility.student) return null;
  if (audience === 'UTP' && !item.visibility.utp) return null;
  if (audience === 'LEADERSHIP' && !item.visibility.leadership) return null;
  if (audience === 'TEACHER' && !item.visibility.teacher) return null;

  // Check privacy cap
  const itemLevel = PRIVACY_ORDINAL[item.privacy_level];
  const allowedLevel = PRIVACY_ORDINAL[AUDIENCE_PRIVACY_CAP[audience]];
  if (itemLevel > allowedLevel) {
    return null;
  }

  // Teacher has full access
  if (audience === 'TEACHER') {
    return item;
  }

  // UTP has academic oversight: hides internal behavioral/wellbeing raw narratives if sensitive
  if (audience === 'UTP') {
    if (item.privacy_level === 'SENSITIVE') {
      return {
        evidence_id: item.evidence_id,
        tenant_id: item.tenant_id,
        student_id: item.student_id,
        course_id: item.course_id,
        teacher_id: item.teacher_id,
        evidence_type: item.evidence_type,
        title: item.title,
        curriculum_alignment: item.curriculum_alignment,
        privacy_level: item.privacy_level,
        visibility: item.visibility,
        created_at: item.created_at,
        updated_at: item.updated_at,
        content: {
          achievement_level: item.content.achievement_level,
          narrative: '[Contenido pedagógico sensible restringido a docente]',
        },
        attachments: [],
      };
    }
    return item;
  }

  // Family and Student views: academic, sanitised, no internal metadata or teacher confidential notes
  if (audience === 'FAMILY' || audience === 'STUDENT') {
    return {
      evidence_id: item.evidence_id,
      student_id: item.student_id,
      course_id: item.course_id,
      evidence_type: item.evidence_type,
      title: item.title,
      content: {
        score: item.content.score,
        max_score: item.content.max_score,
        percentage: item.content.percentage,
        achievement_level: item.content.achievement_level,
        narrative: item.content.narrative,
      },
      curriculum_alignment: item.curriculum_alignment,
      privacy_level: 'STANDARD',
      created_at: item.created_at,
    };
  }

  // Leadership view: aggregate-only indicator view (scrubs direct student identity)
  if (audience === 'LEADERSHIP') {
    return {
      evidence_id: item.evidence_id,
      course_id: item.course_id,
      evidence_type: item.evidence_type,
      title: item.title,
      curriculum_alignment: item.curriculum_alignment,
      content: {
        percentage: item.content.percentage,
        achievement_level: item.content.achievement_level,
      },
      privacy_level: item.privacy_level,
      created_at: item.created_at,
    };
  }

  return null;
}

/**
 * Computes portfolio summary metrics and determines progress trajectory.
 */
export function computePortfolioSummary(
  items: EvidenceItem[],
  totalCurriculumOas?: number
): PortfolioSummary {
  const itemsByType: Record<EvidenceType, number> = {
    ASSESSMENT_RESULT: 0,
    FORMATIVE_OBSERVATION: 0,
    STUDENT_WORK: 0,
    FEEDBACK_RECORD: 0,
    REINFORCEMENT_LOG: 0,
    ATTENDANCE_RECORD: 0,
    INTERVENTION_LOG: 0,
    MEETING_NOTES: 0,
    BEHAVIORAL_NOTE: 0,
    ACHIEVEMENT: 0,
    FLOW_EXECUTION: 0,
  };

  const scores: number[] = [];
  const coveredOas = new Set<string>();
  let lastEvidenceAt: string | undefined = undefined;

  // PROFEA-282: la tendencia compara lo antiguo con lo reciente, sea cual sea el orden recibido.
  const chronological = [...items].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  for (const it of chronological) {
    itemsByType[it.evidence_type] = (itemsByType[it.evidence_type] || 0) + 1;

    if (it.content.percentage !== undefined) {
      scores.push(it.content.percentage);
    } else if (it.content.score !== undefined && it.content.max_score && it.content.max_score > 0) {
      scores.push((it.content.score / it.content.max_score) * 100);
    }

    if (it.curriculum_alignment?.oa_ids) {
      for (const oa of it.curriculum_alignment.oa_ids) {
        coveredOas.add(oa);
      }
    }

    if (!lastEvidenceAt || new Date(it.created_at) > new Date(lastEvidenceAt)) {
      lastEvidenceAt = it.created_at;
    }
  }

  const averageScore = scores.length > 0
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
    : undefined;

  // Compute trend from chronological scores
  let trend: ProgressTrend = 'INSUFFICIENT_DATA';
  if (scores.length >= 3) {
    const half = Math.floor(scores.length / 2);
    const firstHalf = scores.slice(0, half);
    const secondHalf = scores.slice(half);

    const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

    const diff = avgSecond - avgFirst;
    if (diff >= 5) {
      trend = 'IMPROVING';
    } else if (diff <= -5) {
      trend = 'DECLINING';
    } else {
      trend = 'STABLE';
    }
  }

  const oaCoverageCount = coveredOas.size;
  // Sin un total oficial de objetivos no se afirma que falte ninguno.
  const oaGapCount = totalCurriculumOas === undefined ? 0 : Math.max(0, totalCurriculumOas - oaCoverageCount);

  return Object.freeze({
    total_items: items.length,
    items_by_type: Object.freeze(itemsByType),
    average_score: averageScore,
    last_evidence_at: lastEvidenceAt,
    oa_coverage_count: oaCoverageCount,
    oa_gap_count: oaGapCount,
    trend,
  });
}

/**
 * Compiles a student portfolio aggregating evidence items and computing summary.
 */
export function compileStudentPortfolio(params: {
  portfolio_id?: string;
  tenant_id: string;
  student_id: string;
  course_id: string;
  academic_year: number;
  period?: string;
  items: EvidenceItem[];
  totalCurriculumOas?: number;
}): StudentPortfolio {
  const summary = computePortfolioSummary(params.items, params.totalCurriculumOas);
  const now = new Date().toISOString();

  return Object.freeze({
    portfolio_id: params.portfolio_id || `port_${randomUUID()}`,
    tenant_id: params.tenant_id,
    student_id: params.student_id,
    course_id: params.course_id,
    academic_year: params.academic_year,
    period: params.period,
    summary,
    evidence_ids: params.items.map((i) => i.evidence_id),
    status: 'ACTIVE',
    created_at: now,
    updated_at: now,
  });
}

/**
 * Evaluates progress alerts for a portfolio based on empirical evidence signals.
 */
export function evaluateProgressAlerts(
  portfolio: StudentPortfolio,
  items: EvidenceItem[]
): ProgressAlert[] {
  const alerts: ProgressAlert[] = [];
  const now = new Date().toISOString();

  // 1. Declining performance alert
  if (portfolio.summary.trend === 'DECLINING' && (portfolio.summary.average_score ?? 100) < 60) {
    const decliningEvidence = items
      .filter((i) => (i.content.percentage ?? 100) < 60)
      .map((i) => i.evidence_id);

    alerts.push({
      alert_id: `alt_${randomUUID()}`,
      tenant_id: portfolio.tenant_id,
      student_id: portfolio.student_id,
      course_id: portfolio.course_id,
      alert_type: 'DECLINING_PERFORMANCE',
      severity: 'WARNING',
      title: 'Rendimiento en Descenso Detectado',
      description: `El estudiante muestra una tendencia decreciente con un promedio de ${portfolio.summary.average_score}%.`,
      triggering_evidence_ids: decliningEvidence,
      acknowledged: false,
      intervention_created: false,
      created_at: now,
    });
  }

  // 2. Missing evidence / OA gap alert
  if (portfolio.summary.oa_gap_count > 3 && portfolio.summary.total_items > 0) {
    alerts.push({
      alert_id: `alt_${randomUUID()}`,
      tenant_id: portfolio.tenant_id,
      student_id: portfolio.student_id,
      course_id: portfolio.course_id,
      alert_type: 'MISSING_EVIDENCE',
      severity: 'INFO',
      title: 'Brecha de Evidencia Curricular',
      description: `Faltan evidencias registradas para ${portfolio.summary.oa_gap_count} Objetivos de Aprendizaje.`,
      triggering_evidence_ids: [],
      acknowledged: false,
      intervention_created: false,
      created_at: now,
    });
  }

  // 3. Positive breakthrough alert
  if (portfolio.summary.trend === 'IMPROVING' && (portfolio.summary.average_score ?? 0) >= 80) {
    const topEvidence = items
      .filter((i) => (i.content.percentage ?? 0) >= 80)
      .map((i) => i.evidence_id);

    alerts.push({
      alert_id: `alt_${randomUUID()}`,
      tenant_id: portfolio.tenant_id,
      student_id: portfolio.student_id,
      course_id: portfolio.course_id,
      alert_type: 'POSITIVE_BREAKTHROUGH',
      severity: 'INFO',
      title: 'Progreso y Avance Destacado',
      description: `El estudiante ha alcanzado una trayectoria de mejora sobresaliente (${portfolio.summary.average_score}%).`,
      triggering_evidence_ids: topEvidence,
      acknowledged: false,
      intervention_created: false,
      created_at: now,
    });
  }

  return alerts;
}

/**
 * Creates a verified export request with privacy boundaries and token expiration.
 */
export function createEvidenceExportRequest(params: {
  tenant_id: string;
  requester_id: string;
  requester_role: string;
  scope: EvidenceExportScope;
  format: 'PDF' | 'DOCX' | 'CSV' | 'JSON';
  max_privacy_level: EvidencePrivacyLevel;
  expires_in_hours?: number;
}): EvidenceExportRequest {
  const now = new Date();
  const hours = params.expires_in_hours ?? 24;
  const expiresAt = new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  const exportId = `exp_${randomUUID()}`;

  return Object.freeze({
    export_id: exportId,
    tenant_id: params.tenant_id,
    requester_id: params.requester_id,
    requester_role: params.requester_role,
    scope: Object.freeze({ ...params.scope }),
    format: params.format,
    max_privacy_level: params.max_privacy_level,
    status: 'READY',
    download_url: `/api/evidence/export/${exportId}`,
    expires_at: expiresAt,
    created_at: now.toISOString(),
  });
}
