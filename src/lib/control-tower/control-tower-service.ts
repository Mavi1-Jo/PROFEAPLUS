/**
 * PROFE A+ — Control Tower Service
 * Per Prompt Maestro v18 §201–202, REUSE_MAP #10 (Priority: P1)
 *
 * Implements core runtime services for Control Tower institutional oversight:
 * - Role-based panel authorization hierarchy
 * - Multi-category metric aggregation (adoption, usage, verified time saved, cost, risk)
 * - Budget tracking and alert evaluation
 * - Immutable security audit logging
 * - School & network level aggregate synthesis
 *
 * Sources:
 *   SRC06.C10: Control Tower: adoption, usage, time saved, risk, costs,
 *              roles, permissions, audit, budgets, school/network metrics
 *   SRC06.C10.VALUE: Compra institucional justificable
 *   SRC08.SP: Security, roles, audit, compliance readiness, measurable adoption
 */

import { randomUUID } from 'node:crypto';
import type {
  ControlTowerRole,
  ControlTowerPanel,
  ControlTowerMetric,
  MetricCategory,
  BudgetRecord,
  ControlTowerAuditEntry,
  ControlTowerAuditAction,
  SchoolMetrics,
} from './control-tower-types';

/**
 * Role hierarchy levels for Control Tower permissions.
 */
export const ROLE_HIERARCHY_LEVELS: Record<ControlTowerRole, number> = {
  PLATFORM_ADMIN: 5,
  NETWORK_ADMIN: 4,
  DIRECTOR: 3,
  UTP: 2,
  TEACHER: 1,
};

/**
 * Checks whether an actor role satisfies the panel's minimum required role.
 */
export function hasPanelAccess(role: ControlTowerRole, panel: ControlTowerPanel): boolean {
  const actorLevel = ROLE_HIERARCHY_LEVELS[role] ?? 0;
  const requiredLevel = ROLE_HIERARCHY_LEVELS[panel.minimum_role] ?? 999;
  return actorLevel >= requiredLevel;
}

/**
 * Compiles canonical institutional metrics across required categories.
 * Strictly guarantees time savings are evidence-based (SRC06.C10, SRC09.KPI04).
 */
export function compileControlTowerMetrics(params: {
  tenant_id: string;
  total_teachers: number;
  active_teachers: number;
  total_students: number;
  active_students: number;
  verified_hours_saved: number;
  previous_hours_saved?: number;
  total_flows_executed: number;
  students_at_risk_count: number;
  unacknowledged_alerts_count: number;
  budget_allocated: number;
  budget_consumed: number;
  consent_coverage_percent: number;
}): ControlTowerMetric[] {
  if (params.verified_hours_saved < 0) {
    throw new Error('Verified hours saved cannot be negative.');
  }

  const now = new Date().toISOString();
  const metrics: ControlTowerMetric[] = [];

  // 1. ADOPTION: Teacher activation rate
  const teacherActivationRate = params.total_teachers > 0
    ? Math.round((params.active_teachers / params.total_teachers) * 1000) / 10
    : 0;

  metrics.push({
    metric_id: `ct_m_adopt_teachers`,
    name: 'Tasa de Adopción Docente Activa',
    category: 'ADOPTION',
    value_type: 'PERCENTAGE',
    current_value: teacherActivationRate,
    measured_at: now,
  });

  // 2. USAGE: Total automated flows executed
  metrics.push({
    metric_id: `ct_m_usage_flows`,
    name: 'Flujos Automatizados Ejecutados',
    category: 'USAGE',
    value_type: 'NUMBER',
    current_value: params.total_flows_executed,
    measured_at: now,
  });

  // 3. TIME SAVINGS: Verified hours saved (evidence-based)
  const timeSavedTrend: 'UP' | 'DOWN' | 'STABLE' =
    params.previous_hours_saved !== undefined
      ? params.verified_hours_saved > params.previous_hours_saved
        ? 'UP'
        : params.verified_hours_saved < params.previous_hours_saved
        ? 'DOWN'
        : 'STABLE'
      : 'STABLE';

  metrics.push({
    metric_id: `ct_m_time_saved_verified`,
    name: 'Horas Verificadas Recuperadas por Docentes',
    category: 'TIME_SAVINGS',
    value_type: 'DURATION',
    current_value: params.verified_hours_saved,
    previous_value: params.previous_hours_saved,
    trend: timeSavedTrend,
    measured_at: now,
  });

  // 4. RISK: Students at risk & unacknowledged alerts
  metrics.push({
    metric_id: `ct_m_risk_students`,
    name: 'Estudiantes en Alerta Multidimensional Activa',
    category: 'RISK',
    value_type: 'NUMBER',
    current_value: params.students_at_risk_count,
    alert_threshold: 5,
    measured_at: now,
  });

  metrics.push({
    metric_id: `ct_m_risk_unacked_alerts`,
    name: 'Alertas Pendientes de Revisión Docente',
    category: 'RISK',
    value_type: 'NUMBER',
    current_value: params.unacknowledged_alerts_count,
    alert_threshold: 3,
    measured_at: now,
  });

  // 5. COST: Budget consumption rate
  const budgetRate = params.budget_allocated > 0
    ? Math.round((params.budget_consumed / params.budget_allocated) * 1000) / 10
    : 0;

  metrics.push({
    metric_id: `ct_m_cost_budget_pct`,
    name: 'Porcentaje de Presupuesto Consumido',
    category: 'COST',
    value_type: 'PERCENTAGE',
    current_value: budgetRate,
    alert_threshold: 80,
    measured_at: now,
  });

  // 6. COMPLIANCE: Consent coverage rate
  metrics.push({
    metric_id: `ct_m_compliance_consent`,
    name: 'Cobertura de Consentimiento Informado',
    category: 'COMPLIANCE',
    value_type: 'PERCENTAGE',
    current_value: params.consent_coverage_percent,
    alert_threshold: 95,
    measured_at: now,
  });

  return metrics;
}

/**
 * Evaluates budget consumption and triggers threshold warnings.
 */
export function evaluateBudgetAlert(budget: BudgetRecord): {
  alert_triggered: boolean;
  consumption_percent: number;
  status: 'NORMAL' | 'WARNING' | 'EXCEEDED';
} {
  const consumptionPercent = budget.allocated_amount > 0
    ? Math.round((budget.consumed_amount / budget.allocated_amount) * 1000) / 10
    : 0;

  let status: 'NORMAL' | 'WARNING' | 'EXCEEDED' = 'NORMAL';
  if (consumptionPercent >= 100) {
    status = 'EXCEEDED';
  } else if (consumptionPercent >= budget.alert_threshold_percent) {
    status = 'WARNING';
  }

  const alertTriggered = consumptionPercent >= budget.alert_threshold_percent;

  return {
    alert_triggered: alertTriggered,
    consumption_percent: consumptionPercent,
    status,
  };
}

/**
 * Creates an immutable audit log entry for Control Tower administrative operations.
 */
export function createControlTowerAuditEntry(
  entry: Omit<ControlTowerAuditEntry, 'audit_id' | 'timestamp'> & {
    audit_id?: string;
    timestamp?: string;
  }
): ControlTowerAuditEntry {
  if (!entry.tenant_id || !entry.actor_id || !entry.action) {
    throw new Error('Tenant, actor ID, and action are required for audit log entries.');
  }

  return Object.freeze({
    audit_id: entry.audit_id || `aud_${randomUUID()}`,
    tenant_id: entry.tenant_id,
    actor_id: entry.actor_id,
    actor_role: entry.actor_role,
    action: entry.action,
    target_type: entry.target_type,
    target_id: entry.target_id,
    detail: entry.detail,
    ip_hash: entry.ip_hash,
    timestamp: entry.timestamp || new Date().toISOString(),
  });
}

/**
 * Aggregates school-level metrics into a canonical SchoolMetrics snapshot.
 */
export function compileSchoolMetrics(params: {
  school_id: string;
  school_name: string;
  tenant_id: string;
  period: string;
  total_teachers: number;
  active_teachers: number;
  total_students: number;
  active_students: number;
  total_flows_executed: number;
  total_messages_sent: number;
  total_assessments_graded: number;
  verified_hours_saved: number;
}): SchoolMetrics {
  return Object.freeze({
    school_id: params.school_id,
    school_name: params.school_name,
    tenant_id: params.tenant_id,
    period: params.period,
    total_teachers: params.total_teachers,
    active_teachers: params.active_teachers,
    total_students: params.total_students,
    active_students: params.active_students,
    total_flows_executed: params.total_flows_executed,
    total_messages_sent: params.total_messages_sent,
    total_assessments_graded: params.total_assessments_graded,
    estimated_hours_saved: params.verified_hours_saved,
    measured_at: new Date().toISOString(),
  });
}
