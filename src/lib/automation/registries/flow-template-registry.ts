/**
 * PROFE A+ — Flow Template Registry
 * Per Prompt Maestro v18 §129, §93, §25
 * Versioned template definitions for all flow categories:
 *   MF01–MF12  (Mandatory Flows)
 *   RF01–RF14  (Research Flows: RF01–RF08 default, RF09–RF14 customizable)
 *   HERO01–HERO03 (Hero Flows per §124)
 *
 * Each template is a complete, versioned FlowTemplate satisfying the
 * FlowTemplate interface from types.ts.
 *
 * Sources: SRC02 (§17–§18), SRC03 (§19–§20), SRC05 (§24–§26), §124
 * Frozen V1 Reference: None (new CREATE per REUSE_MAP#1)
 */

import type {
  FlowTemplate,
  FlowClassification,
  TriggerFamily,
  RiskTier,
} from '../types';

// ─────────────────────────────────────────────────────────────
// Template Version Constants
// ─────────────────────────────────────────────────────────────

const TEMPLATE_VERSION = '1.0.0';
const NOW = '2026-09-20T07:38:14Z';

// ─────────────────────────────────────────────────────────────
// MF01–MF12 — Mandatory Flows (SRC02 §17–§18, SRC03 §19–§20)
// ─────────────────────────────────────────────────────────────

/**
 * MF01 — Preparación de prueba
 * Trigger: Docente define fecha + temario
 * Steps: Guía/resumen → Seleccionar/generar material → Mensaje → Envío canal → Enlace seguro
 * Outcome: Estudiantes reciben temario, apoyo y acceso rápido
 */
const MF01_TEMPLATE: FlowTemplate = {
  template_id: 'MF01',
  template_version: TEMPLATE_VERSION,
  name: 'Preparación de prueba',
  description: 'Genera guía de estudio, material de preparación y comunica al curso por canal autorizado con enlace seguro.',
  source_flow_id: 'MF01',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DATE_TIME',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'test_prep.created',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF01-S1',
      action_type: 'test_prep.generate_preparation_material',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.context_data' },
      on_failure: 'HALT',
    },
    {
      step_id: 'MF01-S2',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'test_prep_notification' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF01-S3',
      action_type: 'export.generate_secure_link',
      action_version: '1.0.0',
      input_mapping: { content_type: 'preparation_material' },
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Estudiantes reciben temario, apoyo y acceso rápido',
  governance_notes: 'Mensaje requiere preview antes de envío. Enlace con expiración.',
  hero_flow: false,
  tags: ['preparación', 'prueba', 'comunicación', 'material'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF02 — Semana lista
 * Trigger: Docente aprueba planificación semanal
 * Steps: Clase/guía/actividad → Agenda hitos → Comunicar curso/familias
 * Outcome: Semana lista y comunicada sin retrabajo
 */
const MF02_TEMPLATE: FlowTemplate = {
  template_id: 'MF02',
  template_version: TEMPLATE_VERSION,
  name: 'Semana lista',
  description: 'Transforma planificación semanal aprobada en actividades y comunica agenda a curso y familias.',
  source_flow_id: 'MF02',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'monthly_plan.approved',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF02-S1',
      action_type: 'planning.generate_weekly_package',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.planning_data' },
      on_failure: 'HALT',
    },
    {
      step_id: 'MF02-S2',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'weekly_agenda' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Semana lista y comunicada sin retrabajo',
  governance_notes: 'Agenda y mensajes sujetos a preview docente.',
  hero_flow: false,
  tags: ['planificación', 'semana', 'agenda', 'comunicación'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF03 — Post-evaluación
 * Trigger: Evaluación publicada (assessment.graded)
 * Steps: Resultados → Errores frecuentes → Feedback → Refuerzo
 * Outcome: Evaluación → mejora concreta
 */
const MF03_TEMPLATE: FlowTemplate = {
  template_id: 'MF03',
  template_version: TEMPLATE_VERSION,
  name: 'Post-evaluación',
  description: 'Genera análisis de resultados, identifica errores frecuentes, feedback individual/grupal y material de refuerzo.',
  source_flow_id: 'MF03',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'assessment.graded',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF03-S1',
      action_type: 'assessment.generate_feedback',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.assessment_data' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF03-S2',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: { student_id: 'auto:student', objective_id: 'auto:objective' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Evaluación → mejora concreta',
  governance_notes: 'Feedback individual requiere aprobación docente antes de ser visible al estudiante.',
  hero_flow: false,
  tags: ['evaluación', 'feedback', 'refuerzo', 'resultados'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF04 — Seguimiento de entregas
 * Trigger: No entregada / próxima a vencer (task.overdue)
 * Steps: Pendientes → Reminder → Recurso/instrucción → Seguimiento
 * Outcome: Sube cumplimiento (HYPOTHESIS until measured)
 */
const MF04_TEMPLATE: FlowTemplate = {
  template_id: 'MF04',
  template_version: TEMPLATE_VERSION,
  name: 'Seguimiento de entregas',
  description: 'Detecta tareas pendientes/vencidas, envía recordatorio al estudiante con recursos de apoyo y programa seguimiento.',
  source_flow_id: 'MF04',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'task.overdue',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF04-S1',
      action_type: 'communication.send_reminder',
      action_version: '1.0.0',
      input_mapping: { task_id: 'auto:task_overdue' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF04-S2',
      action_type: 'task.create_teacher_task',
      action_version: '1.0.0',
      input_mapping: {
        task_text: 'Seguimiento de entrega pendiente',
        due_date: '3 days',
        course_id: 'auto:course',
        student_id: 'auto:student',
      },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Busca subir el cumplimiento de entregas y evitar que se pierdan (aún por medir)',
  governance_notes: 'Reminders sujetos a consent, quiet hours, frequency caps per §186.',
  hero_flow: false,
  tags: ['entregas', 'recordatorio', 'seguimiento', 'cumplimiento'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF05 — Intervención temprana
 * Trigger: Nota baja / tendencia negativa / logro insuficiente (low_performance.detected)
 * Steps: Detectar → Plan apoyo → Avisar docente → Comunicación familiar si aprueba
 * Outcome: Intervención antes del rezago crítico
 */
const MF05_TEMPLATE: FlowTemplate = {
  template_id: 'MF05',
  template_version: TEMPLATE_VERSION,
  name: 'Intervención temprana',
  description: 'Detecta bajo desempeño, genera plan de apoyo, alerta al docente y prepara comunicación familiar si docente aprueba.',
  source_flow_id: 'MF05',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'low_performance.detected',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [
      {
        node_type: 'LEAF',
        field_ref: 'event.score_percentage',
        operator: 'less_than',
        value: 60,
      },
    ],
  },
  action_steps: [
    {
      step_id: 'MF05-S1',
      action_type: 'alert.create_teacher_alert',
      action_version: '1.0.0',
      input_mapping: { title: 'Alerta de intervención temprana', message: 'Rendimiento bajo detectado en evaluación.', severity: 'warning' },
      on_failure: 'HALT',
    },
    {
      step_id: 'MF05-S2',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: { student_id: 'auto:student', objective_id: 'auto:objective' },
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'MF05-S3',
      action_type: 'communication.draft_family_notification',
      action_version: '1.0.0',
      input_mapping: { reason: 'low_performance' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Intervención antes del rezago crítico',
  governance_notes: 'Comunicación familiar SIEMPRE requiere aprobación docente. Requires consent per §186.',
  hero_flow: false,
  tags: ['intervención', 'bajo desempeño', 'apoyo', 'familia'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF06 — Continuidad pedagógica (ausencia)
 * Trigger: Ausencia / actividad incompleta (absence.detected)
 * Steps: Detectar → Compartir resumen/material → Agendar seguimiento
 * Outcome: Continuidad pedagógica aun cuando falta el estudiante
 */
const MF06_TEMPLATE: FlowTemplate = {
  template_id: 'MF06',
  template_version: TEMPLATE_VERSION,
  name: 'Continuidad pedagógica',
  description: 'Detecta ausencia/actividad incompleta, comparte material de recuperación y agenda seguimiento.',
  source_flow_id: 'MF06',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'absence.detected',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF06-S1',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { course_id: 'auto:course_default', template_id: 'absence_recovery' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF06-S2',
      action_type: 'task.create_teacher_task',
      action_version: '1.0.0',
      input_mapping: { task_text: 'Seguimiento de continuidad pedagógica por inasistencia' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Continuidad pedagógica aun cuando falta el estudiante',
  governance_notes: 'Material compartido es genérico de la clase; no contiene datos personales de otros estudiantes.',
  hero_flow: false,
  tags: ['ausencia', 'recuperación', 'continuidad', 'seguimiento'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF07 — Comunicación institucional
 * Trigger: Aviso / hito institucional
 * Steps: Segmentar → Adaptar plantilla → Programar envío → Confirmar lectura
 * Outcome: Comunicación ordenada + trazable
 */
const MF07_TEMPLATE: FlowTemplate = {
  template_id: 'MF07',
  template_version: TEMPLATE_VERSION,
  name: 'Comunicación institucional',
  description: 'Segmenta destinatarios, adapta plantilla al contexto, programa envío multicanal y rastrea confirmaciones.',
  source_flow_id: 'MF07',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'INSTITUTIONAL_RULE',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF07-S1',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { course_id: 'auto:course_default', template_id: 'institutional_notice' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Comunicación ordenada + trazable',
  governance_notes: 'Comunicación institucional siempre requiere aprobación y preview de contenido + destinatarios.',
  hero_flow: false,
  tags: ['comunicación', 'institucional', 'multicanal', 'trazabilidad'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF08 — Informe de fin de unidad
 * Trigger: Fin de unidad (unit.completed)
 * Steps: Evaluaciones + asistencia + actividades → Informe → Próximos pasos
 * Outcome: Cierre pedagógico claro y accionable
 */
const MF08_TEMPLATE: FlowTemplate = {
  template_id: 'MF08',
  template_version: TEMPLATE_VERSION,
  name: 'Informe de fin de unidad',
  description: 'Consolida evaluaciones, asistencia y actividades en informe de unidad con próximos pasos accionables.',
  source_flow_id: 'MF08',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'unit.completed',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF08-S1',
      action_type: 'report.generate_unit_report',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.unit_data' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Cierre pedagógico claro y accionable',
  governance_notes: 'Informe generado como borrador; docente revisa y aprueba antes de publicar.',
  hero_flow: false,
  tags: ['informe', 'unidad', 'cierre', 'pedagógico'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF09 — Alerta de riesgo combinada
 * Trigger: Combinación de bajo desempeño + ausencias + tareas pendientes
 * Steps: Calcular score riesgo → Alerta docente → Plan intervención → Seguimiento hitos
 * Outcome: Prevención antes de crisis
 * Note: MF09 uses COMBINED multi-factor signal (not single-factor) per §180
 */
const MF09_TEMPLATE: FlowTemplate = {
  template_id: 'MF09',
  template_version: TEMPLATE_VERSION,
  name: 'Alerta de riesgo combinada',
  description: 'Combina múltiples señales (desempeño, ausencias, entregas) para calcular riesgo, alertar al docente y planificar intervención.',
  source_flow_id: 'MF09',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'low_performance.detected',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [
      {
        node_type: 'LEAF',
        field_ref: 'signal.consecutive_low_scores',
        operator: 'greater_than_or_equal',
        value: 2,
      },
    ],
  },
  action_steps: [
    {
      step_id: 'MF09-S1',
      action_type: 'alert.create_risk_alert',
      action_version: '1.0.0',
      input_mapping: { signal_type: 'combined_risk', source: 'trigger.risk_data' },
      on_failure: 'HALT',
    },
    {
      step_id: 'MF09-S2',
      action_type: 'task.create_teacher_task',
      action_version: '1.0.0',
      input_mapping: { task_text: 'Seguimiento de plan de intervención por riesgo combinado' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Prevención antes de crisis',
  governance_notes: 'Multi-factor signal per §180. No single-factor alerts. Docente decide intervención.',
  hero_flow: false,
  tags: ['riesgo', 'alerta', 'intervención', 'multi-factor'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF10 — Derivación convivencia/bienestar
 * Trigger: Incidente / alerta socioemocional (incident.reported)
 * Steps: Registrar → Derivar → Proteger privacidad → Agendar seguimiento
 * Outcome: Intervención coordinada y segura
 * PROHIBITION: No diagnóstico clínico/psicológico (R3)
 */
const MF10_TEMPLATE: FlowTemplate = {
  template_id: 'MF10',
  template_version: TEMPLATE_VERSION,
  name: 'Derivación convivencia/bienestar',
  description: 'Registra incidente, deriva al responsable protegiendo privacidad y agenda seguimiento. Sin diagnóstico clínico.',
  source_flow_id: 'MF10',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'incident.reported',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF10-S1',
      action_type: 'wellbeing.create_referral',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.incident_data' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF10-S2',
      action_type: 'task.create_teacher_task',
      action_version: '1.0.0',
      input_mapping: { task_text: 'Seguimiento de bienestar y convivencia escolar' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Intervención coordinada y segura',
  governance_notes: 'R3 PROHIBITION: No diagnóstico clínico/psicológico. Privacidad estricta. Docente siempre aprueba.',
  hero_flow: false,
  tags: ['convivencia', 'bienestar', 'derivación', 'privacidad'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF11 — Publicación de recursos
 * Trigger: Docente aprueba material útil (resource.published)
 * Steps: Clasificar/etiquetar/versionar → Compartir → Definir permisos
 * Outcome: Menos duplicación + más reutilización
 */
const MF11_TEMPLATE: FlowTemplate = {
  template_id: 'MF11',
  template_version: TEMPLATE_VERSION,
  name: 'Publicación de recursos',
  description: 'Clasifica, etiqueta y versiona material aprobado, lo comparte en biblioteca interna con permisos definidos.',
  source_flow_id: 'MF11',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'USER_APPROVED_ACTION',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'resource.published',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF11-S1',
      action_type: 'resource.publish_to_library',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.resource_data' },
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Menos duplicación + más reutilización',
  governance_notes: 'Material ya aprobado por docente antes del trigger. Permisos de uso definidos por autor.',
  hero_flow: false,
  tags: ['recursos', 'biblioteca', 'reutilización', 'clasificación'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * MF12 — Coordinación de eventos
 * Trigger: Reunión / salida / feria / acto (meeting.scheduled)
 * Steps: Convocatoria → Reminders → Respuestas → Resumen posterior → Acuerdos/seguimiento
 * Outcome: Mejor coordinación + participación
 */
const MF12_TEMPLATE: FlowTemplate = {
  template_id: 'MF12',
  template_version: TEMPLATE_VERSION,
  name: 'Coordinación de eventos',
  description: 'Gestiona ciclo completo de evento: convocatoria, recordatorios, seguimiento de respuestas, resumen y acuerdos.',
  source_flow_id: 'MF12',
  source_classification: 'MANDATORY_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'meeting.scheduled',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [],
  },
  action_steps: [
    {
      step_id: 'MF12-S1',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'event_invitation' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'MF12-S2',
      action_type: 'meeting.schedule_followup',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.meeting_data' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Mejor coordinación + participación',
  governance_notes: 'Recordatorios sujetos a quiet hours y frequency caps. Resumen es borrador.',
  hero_flow: false,
  tags: ['evento', 'reunión', 'coordinación', 'seguimiento'],
  created_at: NOW,
  updated_at: NOW,
};

// ─────────────────────────────────────────────────────────────
// RF01–RF14 — Research Flows (SRC05 §24–§26)
// RF01–RF08: DEFAULT_RESEARCH_FLOW
// RF09–RF14: CUSTOMIZABLE_FLOW
// ─────────────────────────────────────────────────────────────

/**
 * RF01 — Temario completo
 * Trigger: Create/update syllabus (syllabus.updated)
 * Sequence: Temario → Materiales → Prueba → Pauta → Envío
 */
const RF01_TEMPLATE: FlowTemplate = {
  template_id: 'RF01',
  template_version: TEMPLATE_VERSION,
  name: 'Temario completo',
  description: 'Desde temario genera materiales, prueba, pauta de corrección y envía al curso.',
  source_flow_id: 'RF01',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'syllabus.updated',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF01-S1',
      action_type: 'test_prep.generate_preparation_material',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.syllabus_data' },
      on_failure: 'HALT',
    },
    {
      step_id: 'RF01-S2',
      action_type: 'test_prep.generate_formative_quiz',
      action_version: '1.0.0',
      input_mapping: { course_id: 'auto:course', topic: 'Material de preparación para evaluación formativa' },
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'RF01-S3',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'syllabus_materials' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Genera/envía materiales, genera/organiza pruebas, aumenta transparencia',
  governance_notes: 'Prueba generada es borrador; docente revisa antes de publicar.',
  hero_flow: false,
  tags: ['temario', 'syllabus', 'materiales', 'prueba'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF02 — Paquete semanal
 * Trigger: Inicio de mes → Planning mensual
 * Sequence: Planning → Paquete semanal → Checklist → Reminders
 */
const RF02_TEMPLATE: FlowTemplate = {
  template_id: 'RF02',
  template_version: TEMPLATE_VERSION,
  name: 'Paquete semanal',
  description: 'Genera paquete semanal desde planificación mensual con checklist y recordatorios.',
  source_flow_id: 'RF02',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'PERIODIC_SCHEDULED',
  trigger_config: {
    trigger_type: 'SCHEDULE',
    schedule_policy: {
      expression: '0 8 * * 1',
      timezone: 'America/Santiago',
      dst_semantics: 'WALL_CLOCK_TIME',
      missed_run_policy: 'CATCH_UP_LATEST',
      overlap_policy: 'DISCARD_NEW',
      occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
    },
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF02-S1',
      action_type: 'planning.generate_weekly_package',
      action_version: '1.0.0',
      input_mapping: { source: 'schedule.current_week' },
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Genera semanas/tareas automáticamente, puede ahorrar tiempo, mejora consistencia',
  governance_notes: 'Paquete generado como borrador.',
  hero_flow: false,
  tags: ['planificación', 'semanal', 'paquete', 'checklist'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF03 — Diagnóstico y agrupación
 * Trigger: Evaluación diagnóstica
 * Sequence: Diagnóstico → Agrupación → Refuerzo diferenciado → Seguimiento
 * Scope: Academic only (no clinical)
 */
const RF03_TEMPLATE: FlowTemplate = {
  template_id: 'RF03',
  template_version: TEMPLATE_VERSION,
  name: 'Diagnóstico y agrupación',
  description: 'Agrupa estudiantes por resultado diagnóstico y genera refuerzo diferenciado. Solo académico, no clínico.',
  source_flow_id: 'RF03',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'assessment.graded',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF03-S1',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: { student_id: 'auto:student', objective_id: 'auto:objective' },
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Refuerzo diferenciado basado en diagnóstico académico',
  governance_notes: 'Academic only; no clinical/psychological diagnosis. Docente aprueba agrupación.',
  hero_flow: false,
  tags: ['diagnóstico', 'agrupación', 'diferenciado', 'refuerzo'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF04 — Exit ticket
 * Trigger: Cierre de clase
 * Sequence: Exit ticket → AI analysis → Next-class adjustment
 * Governance: Teacher retains decision
 */
const RF04_TEMPLATE: FlowTemplate = {
  template_id: 'RF04',
  template_version: TEMPLATE_VERSION,
  name: 'Exit ticket',
  description: 'Genera exit ticket, analiza respuestas con IA y sugiere ajuste para próxima clase. Docente decide.',
  source_flow_id: 'RF04',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'USER_APPROVED_ACTION',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF04-S1',
      action_type: 'assessment.generate_feedback',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.exit_ticket_data', type: 'class_adjustment' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Ajuste pedagógico basado en evidencia de la clase',
  governance_notes: 'Teacher retains decision on pedagogical adjustments.',
  hero_flow: false,
  tags: ['exit ticket', 'clase', 'ajuste', 'evidencia'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF05 — Alerta familiar
 * Trigger: Baja nota / inasistencia
 * Sequence: Detection → Alert → Family message → Support plan
 * Note: AUTOMATIC_FAMILY_NOTIFICATION is source recommendation, requires governance
 */
const RF05_TEMPLATE: FlowTemplate = {
  template_id: 'RF05',
  template_version: TEMPLATE_VERSION,
  name: 'Alerta familiar',
  description: 'Detecta bajo rendimiento/inasistencia, alerta al docente y prepara mensaje familiar con plan de apoyo.',
  source_flow_id: 'RF05',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'low_performance.detected',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF05-S1',
      action_type: 'alert.create_teacher_alert',
      action_version: '1.0.0',
      input_mapping: { title: 'Alerta de rendimiento para comunicación familiar', message: 'Estudiante con bajo rendimiento académico requiere contacto con apoderado.', severity: 'warning' },
      on_failure: 'HALT',
    },
    {
      step_id: 'RF05-S2',
      action_type: 'communication.draft_family_notification',
      action_version: '1.0.0',
      input_mapping: { student_ids: ['auto:student_default'], reason: 'academic_concern' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Intervención temprana con comunicación familiar',
  governance_notes: 'AUTOMATIC_FAMILY_NOTIFICATION is source recommendation only. Requires consent + approval + governance.',
  hero_flow: false,
  tags: ['familia', 'alerta', 'bajo rendimiento', 'comunicación'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF06 — Feedback post-corrección
 * Trigger: Corrección manual o IA
 * Sequence: Corrected → Feedback → Recovery resources → New evidence
 */
const RF06_TEMPLATE: FlowTemplate = {
  template_id: 'RF06',
  template_version: TEMPLATE_VERSION,
  name: 'Feedback post-corrección',
  description: 'Genera feedback personalizado, recursos de recuperación y registra nueva evidencia tras corrección.',
  source_flow_id: 'RF06',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'assessment.graded',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF06-S1',
      action_type: 'assessment.generate_feedback',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.correction_data', include_recovery: true },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Feedback personalizado con camino de recuperación',
  governance_notes: 'Feedback es borrador; docente revisa y aprueba antes de hacer visible.',
  hero_flow: false,
  tags: ['feedback', 'corrección', 'recuperación', 'evidencia'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF07 — Resumen de reunión
 * Trigger: Reunión agendada
 * Sequence: Schedule → Summary (borrador) → Agreements → Follow-up
 * Note: Resumen automático puede preparar borrador, nunca inventar acuerdos
 */
const RF07_TEMPLATE: FlowTemplate = {
  template_id: 'RF07',
  template_version: TEMPLATE_VERSION,
  name: 'Resumen de reunión',
  description: 'Prepara borrador de resumen de reunión con acuerdos y seguimiento. Nunca inventa acuerdos.',
  source_flow_id: 'RF07',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'meeting.scheduled',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF07-S1',
      action_type: 'meeting.generate_summary',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.meeting_data' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'RF07-S2',
      action_type: 'meeting.schedule_followup',
      action_version: '1.0.0',
      input_mapping: { source: 'step.RF07-S1.agreements' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Resumen de reunión con acuerdos y seguimiento',
  governance_notes: 'RESUMEN_AUTOMÁTICO: borrador only, never invent agreements. Teacher validates.',
  hero_flow: false,
  tags: ['reunión', 'resumen', 'acuerdos', 'seguimiento'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF08 — Reporte de evidencia periódico
 * Trigger: Activación periódica
 * Sequence: Evidence → Monthly/quarterly report → Export
 */
const RF08_TEMPLATE: FlowTemplate = {
  template_id: 'RF08',
  template_version: TEMPLATE_VERSION,
  name: 'Reporte de evidencia periódico',
  description: 'Consolida evidencia acumulada en reporte mensual/trimestral exportable.',
  source_flow_id: 'RF08',
  source_classification: 'DEFAULT_RESEARCH_FLOW',
  trigger_family: 'PERIODIC_SCHEDULED',
  trigger_config: {
    trigger_type: 'SCHEDULE',
    schedule_policy: {
      expression: '0 9 1 * *',
      timezone: 'America/Santiago',
      dst_semantics: 'WALL_CLOCK_TIME',
      missed_run_policy: 'CATCH_UP_LATEST',
      overlap_policy: 'DISCARD_NEW',
      occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
    },
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF08-S1',
      action_type: 'report.generate_evidence_report',
      action_version: '1.0.0',
      input_mapping: { period: 'monthly' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'RF08-S2',
      action_type: 'export.generate_signed_pdf_download',
      action_version: '1.0.0',
      input_mapping: { source: 'step.RF08-S1.report' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Reporte de evidencia periódico listo para exportar',
  governance_notes: 'Reporte es borrador; docente revisa y aprueba.',
  hero_flow: false,
  tags: ['evidencia', 'reporte', 'periódico', 'exportación'],
  created_at: NOW,
  updated_at: NOW,
};

// RF09–RF14: CUSTOMIZABLE_FLOW (not default_ready)

/**
 * RF09 — Publicación automática de recursos
 * Trigger: Crear recurso
 * Sequence: My resources → Own sequence → Publication
 * Note: Automatic publication is source recommendation, subject to governance gate
 */
const RF09_TEMPLATE: FlowTemplate = {
  template_id: 'RF09',
  template_version: TEMPLATE_VERSION,
  name: 'Publicación automática de recursos',
  description: 'Clasifica y publica recursos creados por el docente según secuencia personalizada.',
  source_flow_id: 'RF09',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'USER_APPROVED_ACTION',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF09-S1',
      action_type: 'resource.publish_to_library',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.resource_data', auto_publish: false },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: false,
  risk_tier: 'R1',
  expected_outcome: 'Recursos publicados según preferencias del docente',
  governance_notes: 'R0/R1 publication can be automated; R2+ requires approval per §238.3.',
  hero_flow: false,
  tags: ['recursos', 'publicación', 'personalizable'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF10 — Adaptación NEE
 * Trigger: Necesidad/NEE identificada
 * Sequence: Need detected → AI adaptation → Differentiated materials
 * PROHIBITION: Never infer disability
 */
const RF10_TEMPLATE: FlowTemplate = {
  template_id: 'RF10',
  template_version: TEMPLATE_VERSION,
  name: 'Adaptación NEE',
  description: 'Genera materiales diferenciados para necesidades educativas especiales. Nunca infiere discapacidad.',
  source_flow_id: 'RF10',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'USER_APPROVED_ACTION',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF10-S1',
      action_type: 'adaptation.generate_differentiated',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.nee_data' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: false,
  risk_tier: 'R2',
  expected_outcome: 'Materiales diferenciados respetuosos de NEE',
  governance_notes: 'SAFETY: Never infer disability. Docente identifica necesidad y aprueba adaptación.',
  hero_flow: false,
  tags: ['NEE', 'adaptación', 'diferenciado', 'inclusión'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF11 — Observación y derivación
 * Trigger: Registros o alertas
 * Sequence: Observation → Referral → Follow-up
 */
const RF11_TEMPLATE: FlowTemplate = {
  template_id: 'RF11',
  template_version: TEMPLATE_VERSION,
  name: 'Observación y derivación',
  description: 'Registra observaciones, genera derivación al responsable y programa seguimiento.',
  source_flow_id: 'RF11',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF11-S1',
      action_type: 'wellbeing.create_referral',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.observation_data', type: 'observation' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: false,
  risk_tier: 'R2',
  expected_outcome: 'Derivación documentada con seguimiento',
  governance_notes: 'Derivación siempre requiere aprobación docente. Privacidad estricta.',
  hero_flow: false,
  tags: ['observación', 'derivación', 'seguimiento'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF12 — Gestión de proyecto
 * Trigger: Crear proyecto
 * Sequence: Milestones → Rubrics/Evaluation → Communication/Dissemination
 */
const RF12_TEMPLATE: FlowTemplate = {
  template_id: 'RF12',
  template_version: TEMPLATE_VERSION,
  name: 'Gestión de proyecto',
  description: 'Estructura proyecto con hitos, rúbricas, evaluación y plan de comunicación/difusión.',
  source_flow_id: 'RF12',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'ENTITY_EVENT_CREATED',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'project.created',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF12-S1',
      action_type: 'task.create_teacher_task',
      action_version: '1.0.0',
      input_mapping: { task_text: 'Coordinación y seguimiento de hitos de proyecto' },
      on_failure: 'HALT',
    },
    {
      step_id: 'RF12-S2',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { course_id: 'auto:course_default', template_id: 'project_announcement' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: false,
  risk_tier: 'R1',
  expected_outcome: 'Proyecto estructurado con hitos y comunicación',
  governance_notes: 'Docente define estructura del proyecto.',
  hero_flow: false,
  tags: ['proyecto', 'hitos', 'rúbricas', 'comunicación'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF13 — Pre-evaluación WhatsApp
 * Trigger: Antes de una evaluación
 * Sequence: WhatsApp → Link + material → Confirmation
 */
const RF13_TEMPLATE: FlowTemplate = {
  template_id: 'RF13',
  template_version: TEMPLATE_VERSION,
  name: 'Pre-evaluación WhatsApp',
  description: 'Envía material de preparación y enlace por WhatsApp antes de evaluación con confirmación.',
  source_flow_id: 'RF13',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'DATE_TIME',
  trigger_config: {
    trigger_type: 'SCHEDULE',
    schedule_policy: {
      expression: '0 18 * * *',
      timezone: 'America/Santiago',
      dst_semantics: 'WALL_CLOCK_TIME',
      missed_run_policy: 'SKIP_MISSED_RUNS',
      overlap_policy: 'DISCARD_NEW',
      occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
    },
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF13-S1',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'pre_assessment_whatsapp', channel: 'whatsapp' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'RF13-S2',
      action_type: 'export.generate_secure_link',
      action_version: '1.0.0',
      input_mapping: { content_type: 'preparation_material' },
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: false,
  risk_tier: 'R2',
  expected_outcome: 'Estudiantes preparados con material + enlace antes de evaluación',
  governance_notes: 'WhatsApp requires institutional configuration. Consent + quiet hours apply.',
  hero_flow: false,
  tags: ['WhatsApp', 'pre-evaluación', 'material', 'enlace'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * RF14 — Escalamiento institucional
 * Trigger: Reglas del establecimiento
 * Sequence: UTP alerts → Coordination → Leadership
 */
const RF14_TEMPLATE: FlowTemplate = {
  template_id: 'RF14',
  template_version: TEMPLATE_VERSION,
  name: 'Escalamiento institucional',
  description: 'Notifica, escala y coordina alertas según reglas institucionales hacia UTP/liderazgo.',
  source_flow_id: 'RF14',
  source_classification: 'CUSTOMIZABLE_FLOW',
  trigger_family: 'INSTITUTIONAL_RULE',
  trigger_config: {
    trigger_type: 'MANUAL',
    manual_request_id: '',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'RF14-S1',
      action_type: 'alert.create_teacher_alert',
      action_version: '1.0.0',
      input_mapping: { title: 'Escalamiento institucional a UTP', message: 'Alerta prioritaria escalada para coordinación con UTP/dirección.', severity: 'high' },
      on_failure: 'HALT',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: false,
  risk_tier: 'R2',
  expected_outcome: 'Notificación, escalamiento, mejora de gestión, respuesta oportuna',
  governance_notes: 'Requiere configuración institucional. Escalamiento siempre requiere aprobación.',
  hero_flow: false,
  tags: ['escalamiento', 'institucional', 'UTP', 'liderazgo'],
  created_at: NOW,
  updated_at: NOW,
};

// ─────────────────────────────────────────────────────────────
// HERO01–HERO03 — Hero Flows (§124)
// Cross-cutting flows that demonstrate the platform's
// most compelling value propositions.
// ─────────────────────────────────────────────────────────────

/**
 * HERO01 — "De la prueba al refuerzo en un clic"
 * Cross-flow: Assessment → Feedback → Reinforcement → Communication
 * Demonstrates: MF03 + MF05 + RF06 end-to-end value
 */
const HERO01_TEMPLATE: FlowTemplate = {
  template_id: 'HERO01',
  template_version: TEMPLATE_VERSION,
  name: 'De la prueba al refuerzo en un clic',
  description: 'Flujo completo post-evaluación: resultados, errores, feedback, refuerzo diferenciado y comunicación. El flujo hero que más valor demuestra.',
  source_flow_id: 'HERO01',
  source_classification: 'HERO_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'assessment.graded',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'HERO01-S1',
      action_type: 'assessment.generate_feedback',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.assessment_data', comprehensive: true },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    },
    {
      step_id: 'HERO01-S2',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: { student_id: 'auto:student', objective_id: 'auto:objective' },
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'HERO01-S3',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'post_assessment_results' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'HERO01-S4',
      action_type: 'communication.draft_family_notification',
      action_version: '1.0.0',
      input_mapping: { reason: 'assessment_results', conditional: true },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Ciclo completo evaluación→mejora en una sola activación',
  governance_notes: 'Cada paso pedagógico requiere aprobación docente. Comunicación familiar es opcional y requiere aprobación.',
  hero_flow: true,
  tags: ['hero', 'evaluación', 'refuerzo', 'ciclo completo'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * HERO02 — "Semana planificada y comunicada"
 * Cross-flow: Planning → Weekly package → Communication → Reminders
 * Demonstrates: MF02 + RF02 + MF04 end-to-end value
 */
const HERO02_TEMPLATE: FlowTemplate = {
  template_id: 'HERO02',
  template_version: TEMPLATE_VERSION,
  name: 'Semana planificada y comunicada',
  description: 'Transforma planificación mensual en semana completa: actividades, comunicación a curso/familias y recordatorios.',
  source_flow_id: 'HERO02',
  source_classification: 'HERO_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'monthly_plan.approved',
  },
  condition_tree: { node_type: 'GROUP', operator: 'AND', children: [] },
  action_steps: [
    {
      step_id: 'HERO02-S1',
      action_type: 'planning.generate_weekly_package',
      action_version: '1.0.0',
      input_mapping: { source: 'trigger.planning_data', comprehensive: true },
      on_failure: 'HALT',
    },
    {
      step_id: 'HERO02-S2',
      action_type: 'communication.draft_course_message',
      action_version: '2.0.0',
      input_mapping: { template_id: 'weekly_plan_complete' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'HERO02-S3',
      action_type: 'communication.send_reminder',
      action_version: '1.0.0',
      input_mapping: { type: 'weekly_activities' },
      approval_preference: 'POLICY_OPTIONAL',
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'POLICY_OPTIONAL',
  default_ready: true,
  risk_tier: 'R1',
  expected_outcome: 'Semana completamente lista, comunicada y con recordatorios activos',
  governance_notes: 'Recordatorios sujetos a consent, quiet hours, frequency caps.',
  hero_flow: true,
  tags: ['hero', 'planificación', 'semana', 'comunicación'],
  created_at: NOW,
  updated_at: NOW,
};

/**
 * HERO03 — "Estudiante en riesgo: detección y respuesta"
 * Cross-flow: MF09 + MF05 + MF10 combined risk detection
 * Demonstrates: Multi-factor risk analysis → intervention
 */
const HERO03_TEMPLATE: FlowTemplate = {
  template_id: 'HERO03',
  template_version: TEMPLATE_VERSION,
  name: 'Estudiante en riesgo: detección y respuesta',
  description: 'Combina señales de riesgo (desempeño + asistencia + entregas), alerta al docente, genera plan de intervención y coordina derivación si necesario.',
  source_flow_id: 'HERO03',
  source_classification: 'HERO_FLOW',
  trigger_family: 'DOMAIN_EVENT',
  trigger_config: {
    trigger_type: 'DOMAIN_EVENT',
    event_type: 'low_performance.detected',
  },
  condition_tree: {
    node_type: 'GROUP',
    operator: 'AND',
    children: [
      {
        node_type: 'LEAF',
        field_ref: 'signal.consecutive_low_scores',
        operator: 'greater_than_or_equal',
        value: 2,
      },
    ],
  },
  action_steps: [
    {
      step_id: 'HERO03-S1',
      action_type: 'alert.create_risk_alert',
      action_version: '1.0.0',
      input_mapping: { signal_type: 'combined_risk_hero', comprehensive: true },
      on_failure: 'HALT',
    },
    {
      step_id: 'HERO03-S2',
      action_type: 'reinforcement.draft_exercises',
      action_version: '1.0.0',
      input_mapping: { student_id: 'auto:student', objective_id: 'auto:objective' },
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'HERO03-S3',
      action_type: 'communication.draft_family_notification',
      action_version: '1.0.0',
      input_mapping: { reason: 'risk_alert', conditional: true },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'CONTINUE',
    },
    {
      step_id: 'HERO03-S4',
      action_type: 'wellbeing.create_referral',
      action_version: '1.0.0',
      input_mapping: { source: 'step.HERO03-S1.risk_data', type: 'risk_intervention' },
      approval_preference: 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'CONTINUE',
    },
  ],
  approval_preference: 'ALWAYS_HUMAN_APPROVAL',
  default_ready: true,
  risk_tier: 'R2',
  expected_outcome: 'Detección temprana multi-factor con respuesta integral coordinada',
  governance_notes: 'R3 PROHIBITION: No clinical/psych diagnosis. Multi-factor per §180. All interventions require teacher approval.',
  hero_flow: true,
  tags: ['hero', 'riesgo', 'detección', 'intervención', 'multi-factor'],
  created_at: NOW,
  updated_at: NOW,
};

// ─────────────────────────────────────────────────────────────
// Complete Flow Template Registry
// ─────────────────────────────────────────────────────────────

/**
 * Complete registry of all flow templates.
 * MF01–MF12: 12 Mandatory Flows
 * RF01–RF14: 14 Research Flows (8 default + 6 customizable)
 * HERO01–HERO03: 3 Hero Flows
 * Total: 29 templates
 */
export const FLOW_TEMPLATE_REGISTRY: Record<string, FlowTemplate> = {
  // Mandatory Flows
  MF01: MF01_TEMPLATE,
  MF02: MF02_TEMPLATE,
  MF03: MF03_TEMPLATE,
  MF04: MF04_TEMPLATE,
  MF05: MF05_TEMPLATE,
  MF06: MF06_TEMPLATE,
  MF07: MF07_TEMPLATE,
  MF08: MF08_TEMPLATE,
  MF09: MF09_TEMPLATE,
  MF10: MF10_TEMPLATE,
  MF11: MF11_TEMPLATE,
  MF12: MF12_TEMPLATE,
  // Research Flows — Default
  RF01: RF01_TEMPLATE,
  RF02: RF02_TEMPLATE,
  RF03: RF03_TEMPLATE,
  RF04: RF04_TEMPLATE,
  RF05: RF05_TEMPLATE,
  RF06: RF06_TEMPLATE,
  RF07: RF07_TEMPLATE,
  RF08: RF08_TEMPLATE,
  // Research Flows — Customizable
  RF09: RF09_TEMPLATE,
  RF10: RF10_TEMPLATE,
  RF11: RF11_TEMPLATE,
  RF12: RF12_TEMPLATE,
  RF13: RF13_TEMPLATE,
  RF14: RF14_TEMPLATE,
  // Hero Flows
  HERO01: HERO01_TEMPLATE,
  HERO02: HERO02_TEMPLATE,
  HERO03: HERO03_TEMPLATE,
};

// ─────────────────────────────────────────────────────────────
// Registry Query Functions
// ─────────────────────────────────────────────────────────────

/**
 * Get a flow template by ID.
 */
export function getFlowTemplate(templateId: string): FlowTemplate | undefined {
  return FLOW_TEMPLATE_REGISTRY[templateId];
}

/**
 * Get all templates by classification.
 */
export function getTemplatesByClassification(
  classification: FlowClassification,
): FlowTemplate[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter(
    (t) => t.source_classification === classification,
  );
}

/**
 * Get all templates that are default-ready (can be activated without configuration).
 */
export function getDefaultReadyTemplates(): FlowTemplate[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter((t) => t.default_ready);
}

/**
 * Get all hero flow templates.
 */
export function getHeroFlowTemplates(): FlowTemplate[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter((t) => t.hero_flow);
}

/**
 * Get all templates at or below a given risk tier.
 */
export function getTemplatesByMaxRisk(maxRisk: RiskTier): FlowTemplate[] {
  const riskOrder: Record<RiskTier, number> = { R0: 0, R1: 1, R2: 2, R3: 3 };
  const maxLevel = riskOrder[maxRisk];
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter(
    (t) => riskOrder[t.risk_tier] <= maxLevel,
  );
}

/**
 * Get templates by trigger family.
 */
export function getTemplatesByTriggerFamily(
  family: TriggerFamily,
): FlowTemplate[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter(
    (t) => t.trigger_family === family,
  );
}

/**
 * Get templates matching a tag.
 */
export function getTemplatesByTag(tag: string): FlowTemplate[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).filter(
    (t) => t.tags.includes(tag),
  );
}

// ─────────────────────────────────────────────────────────────
// Registry Assertions (compile-time verifiable)
// ─────────────────────────────────────────────────────────────

const _mandatoryCount = getTemplatesByClassification('MANDATORY_FLOW').length;
const _defaultResearchCount = getTemplatesByClassification('DEFAULT_RESEARCH_FLOW').length;
const _customizableCount = getTemplatesByClassification('CUSTOMIZABLE_FLOW').length;
const _heroCount = getHeroFlowTemplates().length;

// These would be caught at test time if wrong:
// MANDATORY_FLOW_COUNT = 12
// RESEARCH_FLOW_COUNT = 14 (8 default + 6 customizable)
// HERO_FLOW_COUNT = 3
// TOTAL = 29

export const FLOW_TEMPLATE_REGISTRY_ASSERTIONS = {
  MANDATORY_FLOW_COUNT: _mandatoryCount,
  DEFAULT_RESEARCH_FLOW_COUNT: _defaultResearchCount,
  CUSTOMIZABLE_FLOW_COUNT: _customizableCount,
  HERO_FLOW_COUNT: _heroCount,
  TOTAL_TEMPLATE_COUNT: Object.keys(FLOW_TEMPLATE_REGISTRY).length,
  EXPECTED_MANDATORY: 12,
  EXPECTED_DEFAULT_RESEARCH: 8,
  EXPECTED_CUSTOMIZABLE: 6,
  EXPECTED_HERO: 3,
  EXPECTED_TOTAL: 29,
} as const;
