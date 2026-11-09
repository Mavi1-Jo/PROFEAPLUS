/**
 * PROFE A+ — Impact Engine Types
 * Per Prompt Maestro v18 §184
 * REUSE_MAP #9 (Priority: P1)
 *
 * Defines the type contracts for measuring and reporting platform impact:
 * - KPI definitions (SRC09.KPI01–KPI12)
 * - Time-saved measurement (no invented hours)
 * - Adoption and engagement metrics
 * - Impact dashboards
 *
 * Sources:
 *   SRC09.KPI01–KPI12: 12 KPIs with names and definitions
 *   SRC06.C10: Control Tower: adoption, usage, time saved, risk, costs
 *   SRC09.KPI04.DEF: "no invent hours" — time savings must be evidence-based
 *   SRC14.KC.VERDICT: Real saving > technical discourse
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// KPI Framework
// ─────────────────────────────────────────────────────────────

/**
 * KPI identifier from SOURCE_ATOM_LEDGER SRC09.KPI01–KPI12.
 */
export type KpiId =
  | 'KPI01'  // Activación docente
  | 'KPI02'  // WAU/MAU docentes
  | 'KPI03'  // Flujos ejecutados por semana
  | 'KPI04'  // Tiempo ahorrado
  | 'KPI05'  // Materiales reutilizados
  | 'KPI06'  // Uso por módulo
  | 'KPI07'  // Cobertura estudiantes/cursos
  | 'KPI08'  // Mensajes a familias
  | 'KPI09'  // Tiempo corrección reducido
  | 'KPI10'  // Retención mensual
  | 'KPI11'  // NPS / satisfacción
  | 'KPI12'  // Errores/intervenciones humanas
  ;

/**
 * KPI definition — describes what a KPI measures and how.
 */
export interface KpiDefinition {
  readonly kpi_id: KpiId;
  readonly name: string;
  readonly description: string;
  /** Unit of measurement */
  readonly unit: KpiUnit;
  /** How this KPI is calculated */
  readonly calculation_method: string;
  /** Data sources for this KPI */
  readonly data_sources: string[];
  /** Whether this KPI can be auto-computed from platform data */
  readonly auto_computable: boolean;
  /** Direction: higher is better, lower is better, or target range */
  readonly direction: 'HIGHER_BETTER' | 'LOWER_BETTER' | 'TARGET_RANGE';
  /** Target value (if defined) */
  readonly target?: number;
  /** WARNING: SRC09.KPI04.DEF constraint */
  readonly no_invented_metrics: boolean;
  /** Measurement cadence */
  readonly cadence: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
}

/**
 * KPI unit of measurement.
 */
export type KpiUnit =
  | 'PERCENTAGE'     // e.g., % active teachers
  | 'COUNT'          // e.g., flows executed
  | 'HOURS'          // e.g., time saved (MUST be evidence-based, no invention)
  | 'RATIO'          // e.g., WAU/MAU
  | 'SCORE'          // e.g., NPS
  ;

/**
 * KPI measurement — a single data point for a KPI at a point in time.
 */
export interface KpiMeasurement {
  readonly measurement_id: string;
  readonly tenant_id: string;
  readonly kpi_id: KpiId;
  readonly value: number;
  readonly measured_at: string;
  readonly period_start: string;
  readonly period_end: string;
  /** How the value was obtained */
  readonly source: 'COMPUTED' | 'ESTIMATED' | 'MANUAL';
  /** Confidence level */
  readonly confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  /** Context / breakdown */
  readonly dimensions?: KpiDimension[];
}

/**
 * KPI dimension for breakdown analysis.
 */
export interface KpiDimension {
  readonly dimension_type: 'COURSE' | 'TEACHER' | 'MODULE' | 'LEVEL' | 'SUBJECT';
  readonly dimension_id: string;
  readonly dimension_label: string;
  readonly value: number;
}

/**
 * Time-saved evidence record.
 * SRC09.KPI04: "Horas ahorradas semanalmente por docente (no invent hours)"
 * Time savings MUST be backed by measurable evidence.
 */
export interface TimeSavedEvidence {
  readonly evidence_id: string;
  readonly tenant_id: string;
  readonly teacher_id: string;
  readonly period: string;
  /** Activity that was automated/simplified */
  readonly activity_type: string;
  /** Estimated time before automation (from teacher self-report or benchmark) */
  readonly baseline_minutes: number;
  /** Actual time with platform (measured) */
  readonly actual_minutes: number;
  /** Calculated savings */
  readonly saved_minutes: number;
  /** How baseline was established */
  readonly baseline_source: 'TEACHER_SELF_REPORT' | 'INDUSTRY_BENCHMARK' | 'MEASURED_BASELINE';
  /** Disclaimer: estimates are approximate */
  readonly is_estimate: boolean;
}

// ─────────────────────────────────────────────────────────────
// Complete KPI Registry
// ─────────────────────────────────────────────────────────────

/**
 * All 12 KPIs from SRC09.
 */
export const KPI_DEFINITIONS: Record<KpiId, KpiDefinition> = {
  KPI01: {
    kpi_id: 'KPI01', name: 'Activación docente', description: '% docentes activos en plataforma',
    unit: 'PERCENTAGE', calculation_method: 'active_teachers / total_teachers * 100',
    data_sources: ['profiles', 'auth_events'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI02: {
    kpi_id: 'KPI02', name: 'WAU/MAU docentes', description: 'Docentes activos semanal/mensualmente',
    unit: 'RATIO', calculation_method: 'weekly_active / monthly_active',
    data_sources: ['auth_events', 'activity_logs'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'WEEKLY',
  },
  KPI03: {
    kpi_id: 'KPI03', name: 'Flujos ejecutados por semana', description: 'Track: created, executed, weekly executions',
    unit: 'COUNT', calculation_method: 'COUNT(automation_executions WHERE week=current)',
    data_sources: ['automation_executions'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'WEEKLY',
  },
  KPI04: {
    kpi_id: 'KPI04', name: 'Tiempo ahorrado', description: 'Horas ahorradas semanalmente por docente (no invent hours)',
    unit: 'HOURS', calculation_method: 'SUM(time_saved_evidence.saved_minutes) / 60',
    data_sources: ['time_saved_evidence'], auto_computable: false,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'WEEKLY',
  },
  KPI05: {
    kpi_id: 'KPI05', name: 'Materiales reutilizados', description: '% recursos reutilizados desde plataforma',
    unit: 'PERCENTAGE', calculation_method: 'reused_resources / total_resources * 100',
    data_sources: ['resources', 'resource_usage'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI06: {
    kpi_id: 'KPI06', name: 'Uso por módulo', description: 'Uso relativo de cada módulo',
    unit: 'COUNT', calculation_method: 'GROUP BY module, COUNT(interactions)',
    data_sources: ['activity_logs'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI07: {
    kpi_id: 'KPI07', name: 'Cobertura estudiantes/cursos', description: '% estudiantes y cursos activos',
    unit: 'PERCENTAGE', calculation_method: 'active_students / total_students * 100',
    data_sources: ['students', 'courses', 'activity_logs'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI08: {
    kpi_id: 'KPI08', name: 'Mensajes a familias', description: 'Volume, delivery, reading/ack when available, valid effectiveness proxies',
    unit: 'COUNT', calculation_method: 'COUNT(messages WHERE recipient_type=GUARDIAN)',
    data_sources: ['messages', 'delivery_records'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI09: {
    kpi_id: 'KPI09', name: 'Tiempo corrección reducido', description: '% reduction in correction time',
    unit: 'PERCENTAGE', calculation_method: '(baseline_correction_time - current) / baseline * 100',
    data_sources: ['grading_events', 'time_saved_evidence'], auto_computable: false,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI10: {
    kpi_id: 'KPI10', name: 'Retención mensual', description: '% docentes que siguen activos',
    unit: 'PERCENTAGE', calculation_method: 'retained_teachers / previous_active * 100',
    data_sources: ['auth_events', 'profiles'], auto_computable: true,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'MONTHLY',
  },
  KPI11: {
    kpi_id: 'KPI11', name: 'NPS / satisfacción', description: 'Satisfacción de docentes y equipos directivos',
    unit: 'SCORE', calculation_method: '(promoters - detractors) / total * 100',
    data_sources: ['survey_responses'], auto_computable: false,
    direction: 'HIGHER_BETTER', no_invented_metrics: true, cadence: 'QUARTERLY',
  },
  KPI12: {
    kpi_id: 'KPI12', name: 'Errores/intervenciones humanas', description: '% casos que requieren revisión manual (lower HITL not automatically better when safety requires it)',
    unit: 'PERCENTAGE', calculation_method: 'manual_interventions / total_ai_outputs * 100',
    data_sources: ['grading_events', 'automation_executions'], auto_computable: true,
    direction: 'TARGET_RANGE', target: 15, no_invented_metrics: true, cadence: 'MONTHLY',
  },
};

/**
 * Impact dashboard configuration for Control Tower.
 */
export interface ImpactDashboard {
  readonly dashboard_id: string;
  readonly tenant_id: string;
  readonly name: string;
  /** KPIs shown on this dashboard */
  readonly kpi_ids: KpiId[];
  /** Audience role for this dashboard */
  readonly audience: 'TEACHER' | 'UTP' | 'LEADERSHIP' | 'ADMIN';
  /** Time range for data */
  readonly default_period: 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR';
  /** Whether comparative data is shown */
  readonly show_comparison: boolean;
  readonly created_at: string;
}
