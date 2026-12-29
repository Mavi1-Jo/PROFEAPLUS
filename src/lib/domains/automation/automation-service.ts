/**
 * PROFE A+ — Automation Hub Domain Service
 * Sourced from Prompt Maestro v18 §129, AE1-P0 Foundation, and P0-04 Product Closure.
 * Exposes 29 Flow Templates, Definition Lifecycle, Real PostgreSQL Execution Log, and Approvals.
 */

import {
  APPROVAL_WAIT_NOT_CONNECTED_MESSAGE,
  isApprovalWaitMissing, isTriggerEngineConnected, ENGINE_NOT_CONNECTED_MESSAGE } from '@/lib/automation/engine/engine-connection';
import { SupabaseClient } from '@supabase/supabase-js';
import { FLOW_TEMPLATE_REGISTRY } from '@/lib/automation/registries/flow-template-registry';
import { FlowTemplate, ApprovalPreference } from '@/lib/automation/types';

// Executable actions supported with physical commit adapters
const EXECUTABLE_ACTION_TYPES = new Set([
  'alert.create_teacher_alert',
  'communication.draft_course_message',
  'communication.draft_guardian_message',
  'communication.draft_family_notification',
  'communication.send_reminder',
  'task.create_teacher_task',
]);

/**
 * PROFEA-938 (Owner decision 2026-12-21, option b): until a real approval wait exists for
 * event-driven flows, a template that is NOT manual and requires ALWAYS_HUMAN_APPROVAL cannot be
 * activated, because the outbox engine would execute it without any human approval (today: RF05).
 * Manual templates (MF07, RF14) are never executed by events and keep their approval at commit time.
 */
export function isApprovalWaitMissingForTemplate(template: FlowTemplate): boolean {
  return (
    template.trigger_config.trigger_type !== 'MANUAL' &&
    template.approval_preference === 'ALWAYS_HUMAN_APPROVAL'
  );
}

const COURSE_PLACEHOLDERS = new Set(['auto:course', 'auto:course_default']);

/**
 * Reemplaza el curso "automático" de las plantillas por el curso que el docente eligió al configurarla.
 * Los pasos que no usan curso quedan intactos; sin curso elegido no se cambia nada.
 */
export function applyCourseToSteps<T extends { input_mapping?: Record<string, unknown> }>(
  steps: readonly T[],
  courseId?: string | null
): T[] {
  if (!courseId) return steps.map((st) => st);
  return steps.map((st) => {
    if (!st.input_mapping) return st;
    const mapped: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(st.input_mapping)) {
      mapped[k] = typeof v === 'string' && COURSE_PLACEHOLDERS.has(v) ? courseId : v;
    }
    return { ...st, input_mapping: mapped };
  });
}

export interface AutomationCatalogItem {
  id: string;
  technicalCode: string;
  name: string;
  category: 'MANDATORY_FLOW' | 'DEFAULT_RESEARCH_FLOW' | 'CUSTOMIZABLE_FLOW' | 'HERO_FLOW';
  categoryLabel: string;
  description: string;
  expectedOutcome: string;
  triggerDescription: string;
  actionsDescription: string;
  riskTier: string;
  approvalPreference: ApprovalPreference;
  requiresApproval: boolean;
  executability: 'E2E_EXECUTABLE' | 'PARTIAL' | 'CONTRACT_ONLY';
  blockerReason?: string;
  tags: string[];
}

export interface AutomationDefinitionRecord {
  id: string;
  teacherId: string;
  name: string;
  description: string | null;
  status: 'DRAFT' | 'ENABLED' | 'PAUSED' | 'DISABLED' | 'ARCHIVED';
  currentVersionId: string | null;
  templateId: string | null;
  approvalPreference: string | null;
  createdAt: string;
  updatedAt: string;
  courseId?: string | null;
}

export interface AutomationExecutionRecord {
  executionId: string;
  definitionId: string;
  definitionName?: string;
  triggerIdentity: string;
  status: string;
  currentStep: number;
  attemptCount: number;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
  stepsCount: number;
}

export interface AutomationApprovalRecord {
  approvalId: string;
  executionId: string;
  executionStepId: string;
  actionType: string;
  actionVersion: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  resolvedAt: string | null;
  automationName?: string;
}

export interface DryRunSimulationResult {
  templateId: string;
  name: string;
  trigger: {
    family: string;
    type: string;
    description: string;
  };
  conditionSummary: string;
  simulatedSteps: Array<{
    stepId: string;
    actionType: string;
    actionDescription: string;
    requiresApproval: boolean;
    simulatedOutput: string;
  }>;
  requiresHumanReview: boolean;
  safetyGuarantees: string[];
}

const CATEGORY_LABELS: Record<string, string> = {
  MANDATORY_FLOW: 'Flujo Esencial',
  DEFAULT_RESEARCH_FLOW: 'Acompañamiento Base',
  CUSTOMIZABLE_FLOW: 'Acompañamiento Institucional',
  HERO_FLOW: 'Flujo Integral Hero',
};

const ACTION_LABELS: Record<string, string> = {
  'alert.create_teacher_alert': 'Crear alerta para el docente',
  'communication.draft_course_message': 'Redactar borrador para el curso',
  'communication.draft_guardian_message': 'Redactar mensaje personalizado al apoderado',
  'communication.draft_family_notification': 'Redactar comunicación a la familia',
  'communication.send_reminder': 'Preparar recordatorio por canal autorizado',
  'task.create_teacher_task': 'Crear tarea en pendientes del docente',
  'test_prep.generate_preparation_material': 'Generar temario y guía de estudio',
  'export.generate_secure_link': 'Crear enlace de acceso seguro',
  'planning.generate_weekly_package': 'Generar paquete de planificación semanal',
  'assessment.generate_feedback': 'Generar retroalimentación pedagógica',
  'reinforcement.draft_exercises': 'Diseñar ejercicios de refuerzo adaptativo',
  'report.generate_unit_report': 'Generar informe de fin de unidad',
  'alert.create_risk_alert': 'Crear alerta multi-factor de rezago',
  'wellbeing.create_referral': 'Registrar derivación a bienestar / orientación',
  'resource.publish_to_library': 'Publicar recurso en biblioteca docente',
  'meeting.schedule_followup': 'Coordinar seguimiento de reunión',
  'meeting.generate_summary': 'Generar minuta de reunión',
  'report.generate_evidence_report': 'Generar reporte de evidencias pedagógicas',
  'export.generate_signed_pdf_download': 'Descargar acta oficial en PDF',
  'adaptation.generate_differentiated': 'Generar adaptación curricular NEE',
  'test_prep.generate_formative_quiz': 'Generar prueba formativa',
};

const DOMAIN_EVENT_LABELS: Record<string, string> = {
  'assessment.graded': 'Al calificar una evaluación',
  'monthly_plan.approved': 'Al aprobar una planificación mensual',
  'pedagogical_report.approved': 'Al aprobar un informe pedagógico',
  'test_prep.created': 'Al preparar una prueba o evaluación',
  'absence.detected': 'Al registrar inasistencia a evaluación',
  'task.overdue': 'Cuando una tarea docente vence',
  'low_performance.detected': 'Al detectar notas deficientes o rezago',
  'unit.completed': 'Al finalizar una unidad didáctica',
  'syllabus.updated': 'Al actualizar el programa del curso',
};

function describeTrigger(template: FlowTemplate): string {
  if (template.trigger_config.trigger_type === 'DOMAIN_EVENT') {
    const eventType = template.trigger_config.event_type;
    return DOMAIN_EVENT_LABELS[eventType] || 'Al ocurrir una actividad en el curso';
  }
  if (template.trigger_config.trigger_type === 'SCHEDULE') {
    return 'De forma periódica y programada';
  }
  if (template.trigger_config.trigger_type === 'STATE_CHANGE') {
    return 'Al actualizar el estado de una actividad docente';
  }
  if (template.trigger_config.trigger_type === 'MANUAL') {
    return 'Al activarlo el docente';
  }
  return 'Inicio configurado en Profe A+';
}

/**
 * Returns the complete 29-template catalog formatted for the teacher UI.
 */
export function getAutomationCatalog(): AutomationCatalogItem[] {
  return Object.values(FLOW_TEMPLATE_REGISTRY).map((t) => {
    const actions = t.action_steps.map((s) => s.action_type);
    const missingActions = actions.filter((a) => !EXECUTABLE_ACTION_TYPES.has(a));

    let executability: 'E2E_EXECUTABLE' | 'PARTIAL' | 'CONTRACT_ONLY' = 'E2E_EXECUTABLE';
    let blockerReason: string | undefined = undefined;

    if (missingActions.length > 0) {
      if (missingActions.length === actions.length) {
        executability = 'CONTRACT_ONLY';
        blockerReason = 'Flujo disponible próximamente en Profe A+';
      } else {
        executability = 'PARTIAL';
        blockerReason = 'Flujo disponible próximamente en Profe A+';
      }
    } else if (isApprovalWaitMissingForTemplate(t)) {
      executability = 'PARTIAL';
      blockerReason = 'Este flujo necesita tu aprobación antes de actuar. Disponible próximamente en Profe A+';
    } else if (!isTriggerEngineConnected(t.trigger_config as { trigger_type?: string; event_type?: string })) {
      executability = 'PARTIAL';
      blockerReason = ENGINE_NOT_CONNECTED_MESSAGE;
    }

    const actionsDescription = actions.map((a) => ACTION_LABELS[a] || a).join(' → ');

    return {
      id: t.template_id,
      technicalCode: t.template_id,
      name: t.name,
      category: t.source_classification as AutomationCatalogItem['category'],
      categoryLabel: CATEGORY_LABELS[t.source_classification] || 'Automatización',
      description: t.description,
      expectedOutcome: t.expected_outcome,
      triggerDescription: describeTrigger(t),
      actionsDescription,
      riskTier: t.risk_tier,
      approvalPreference: t.approval_preference,
      requiresApproval: t.approval_preference === 'ALWAYS_HUMAN_APPROVAL',
      executability,
      blockerReason,
      tags: t.tags || [],
    };
  });
}

/**
 * Retrieves a teacher's configured automations from PostgreSQL under RLS.
 */
export async function getTeacherAutomationDefinitions(
  supabase: SupabaseClient,
  teacherId: string
): Promise<AutomationDefinitionRecord[]> {
  const { data, error } = await supabase
    .from('automation_definitions')
    .select(`
      id,
      teacher_id,
      name,
      description,
      status,
      current_version_id,
      created_at,
      updated_at
    `)
    .eq('teacher_id', teacherId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(`Error al cargar automatizaciones: ${error.message}`);
  }

  const defs: AutomationDefinitionRecord[] = [];
  for (const row of data || []) {
    let templateId: string | null = null;
    let approvalPreference: string | null = null;

    if (row.current_version_id) {
      const { data: ver } = await supabase
        .from('automation_definition_versions')
        .select('template_id, approval_preference')
        .eq('id', row.current_version_id)
        .single();
      if (ver) {
        templateId = ver.template_id;
        approvalPreference = ver.approval_preference;
      }
    }

    defs.push({
      id: row.id,
      teacherId: row.teacher_id,
      name: row.name,
      description: row.description,
      status: row.status,
      currentVersionId: row.current_version_id,
      templateId,
      approvalPreference,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  return defs;
}

/**
 * Creates or activates an automation definition from a catalog template.
 */
export async function createOrActivateAutomationDefinition(
  supabase: SupabaseClient,
  teacherId: string,
  params: {
    templateId: string;
    courseId?: string;
    approvalPreference?: ApprovalPreference;
    status?: 'ENABLED' | 'PAUSED' | 'DRAFT';
  }
): Promise<{ definitionId: string; versionId: string; status: string }> {
  const template = FLOW_TEMPLATE_REGISTRY[params.templateId];
  if (!template) {
    throw new Error(`Template '${params.templateId}' no encontrado.`);
  }

  // Fail-closed verification: check if template actions are executable
  // PROFEA-938 (AUT-02): the filter applies to the EFFECTIVE status. An omitted status defaults to
  // ENABLED, so it must be checked exactly like an explicit 'ENABLED'.
  const desiredStatus = params.status || 'ENABLED';
  const actions = template.action_steps.map((s) => s.action_type);
  const missingActions = actions.filter((a) => !EXECUTABLE_ACTION_TYPES.has(a));
  if (missingActions.length > 0 && desiredStatus === 'ENABLED') {
    throw new Error(
      `No se puede activar el template '${params.templateId}' porque contiene acciones no integradas en el motor: ${missingActions.join(', ')}`
    );
  }

  if (desiredStatus === 'ENABLED' && isApprovalWaitMissingForTemplate(template)) {
    throw new Error(
      `No se puede activar el template '${params.templateId}' porque requiere aprobación humana y el motor aún no espera esa aprobación en flujos por evento.`
    );
  }

  if (desiredStatus === 'ENABLED' && !isTriggerEngineConnected(template.trigger_config as { trigger_type?: string; event_type?: string })) {
    throw new Error(
      `No se puede activar el template '${params.templateId}': ${ENGINE_NOT_CONNECTED_MESSAGE}`
    );
  }

  const effectiveApproval = params.approvalPreference || template.approval_preference;

  // La preferencia elegida por el docente también cuenta: una plantilla pensada sin aprobación se puede
  // configurar para pedirla, y el motor aún no espera esa aprobación (misma decisión PROFEA-938).
  if (desiredStatus === 'ENABLED' && isApprovalWaitMissing(template.trigger_config.trigger_type, [effectiveApproval])) {
    throw new Error(`No se puede activar el template '${params.templateId}': ${APPROVAL_WAIT_NOT_CONNECTED_MESSAGE}`);
  }

  // El curso elegido debe ser del docente y se guarda en los pasos de la versión (antes se descartaba).
  if (params.courseId) {
    const { data: ownCourse } = await supabase
      .from('courses')
      .select('id')
      .eq('id', params.courseId)
      .eq('user_id', teacherId)
      .maybeSingle();
    if (!ownCourse) {
      throw new Error('El curso elegido no existe o no es tuyo.');
    }
  }
  const actionStepsToSave = applyCourseToSteps(template.action_steps, params.courseId);

  // Check if an existing definition exists for this template & teacher
  const { data: existingDefs } = await supabase
    .from('automation_definitions')
    .select('id, current_version_id, status')
    .eq('teacher_id', teacherId)
    .eq('name', template.name)
    .limit(1);

  const existingDef = (existingDefs || [])[0];

  let definitionId: string;

  if (existingDef) {
    definitionId = existingDef.id;
  } else {
    // Insert new definition in DRAFT status first to satisfy FK current_version_id
    const { data: newDef, error: defErr } = await supabase
      .from('automation_definitions')
      .insert({
        ownership_scope: `teacher:${teacherId}`,
        teacher_id: teacherId,
        name: template.name,
        description: template.description,
        status: 'DRAFT',
      })
      .select('id')
      .single();

    if (defErr || !newDef) {
      throw new Error(`Error al crear automatización: ${defErr?.message || 'Error desconocido'}`);
    }
    definitionId = newDef.id;
  }

  // Create version 1
  const { data: versions } = await supabase
    .from('automation_definition_versions')
    .select('version_number')
    .eq('definition_id', definitionId)
    .order('version_number', { ascending: false })
    .limit(1);

  const nextVersionNumber = ((versions || [])[0]?.version_number || 0) + 1;

  // Ensure valid manual_request_id for MANUAL trigger
  let triggerConfig = { ...template.trigger_config };
  if (
    triggerConfig.trigger_type === 'MANUAL' &&
    (!triggerConfig.manual_request_id || triggerConfig.manual_request_id === '')
  ) {
    triggerConfig = {
      ...triggerConfig,
      manual_request_id: crypto.randomUUID(),
    };
  }

  const { data: newVer, error: verErr } = await supabase
    .from('automation_definition_versions')
    .insert({
      definition_id: definitionId,
      version_number: nextVersionNumber,
      template_id: template.template_id,
      template_version: template.template_version,
      template_registry_version: '1.0.0',
      trigger: triggerConfig,
      condition_tree: template.condition_tree,
      action_steps: actionStepsToSave,
      approval_preference: effectiveApproval,
      created_by: teacherId,
    })
    .select('id')
    .single();

  if (verErr || !newVer) {
    throw new Error(`Error al crear versión de automatización: ${verErr?.message || 'Error desconocido'}`);
  }

  // Update definition with current_version_id and desired status
  const { error: updateErr } = await supabase
    .from('automation_definitions')
    .update({
      current_version_id: newVer.id,
      status: desiredStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', definitionId);

  if (updateErr) {
    throw new Error(`Error al actualizar estado de automatización: ${updateErr.message}`);
  }

  return {
    definitionId,
    versionId: newVer.id,
    status: desiredStatus,
  };
}

/**
 * Updates status of an automation definition (ENABLED, PAUSED, ARCHIVED).
 */
export async function updateAutomationDefinitionStatus(
  supabase: SupabaseClient,
  teacherId: string,
  definitionId: string,
  newStatus: 'ENABLED' | 'PAUSED' | 'ARCHIVED'
): Promise<void> {
  // If enabling, verify current_version_id is set
  if (newStatus === 'ENABLED') {
    const { data: def } = await supabase
      .from('automation_definitions')
      .select('current_version_id')
      .eq('id', definitionId)
      .eq('teacher_id', teacherId)
      .single();

    if (!def || !def.current_version_id) {
      throw new Error('No se puede habilitar una automatización sin versión activa.');
    }

    // PROFEA-938 (AUT-02): reactivating (PAUSED/DRAFT -> ENABLED) must re-apply the executable-actions
    // filter to the current version, otherwise a definition saved as PAUSED/DRAFT bypasses it.
    const { data: version } = await supabase
      .from('automation_definition_versions')
      .select('action_steps, template_id, trigger, approval_preference')
      .eq('id', def.current_version_id)
      .single();
    const versionTemplate = version?.template_id ? FLOW_TEMPLATE_REGISTRY[version.template_id as string] : undefined;
    if (versionTemplate && isApprovalWaitMissingForTemplate(versionTemplate)) {
      throw new Error(
        `No se puede habilitar la automatización '${versionTemplate.template_id}' porque requiere aprobación humana y el motor aún no espera esa aprobación en flujos por evento.`
      );
    }
    const steps = (version?.action_steps as Array<{ action_type?: string; approval_preference?: string }> | null) || null;
    if (!steps) {
      throw new Error('No se puede habilitar una automatización cuya versión activa no se pudo verificar.');
    }
    // "Reanudar" no puede saltarse lo que se exige al activar: el evento debe estar conectado al motor
    // y, si el flujo pide aprobación, el motor debe esperarla.
    const versionTrigger = (version?.trigger as { trigger_type?: string; event_type?: string } | null) || {};
    if (!isTriggerEngineConnected(versionTrigger)) {
      throw new Error(`No se puede reanudar esta automatización: ${ENGINE_NOT_CONNECTED_MESSAGE}`);
    }
    if (
      isApprovalWaitMissing(versionTrigger.trigger_type, [
        version?.approval_preference as string | undefined,
        ...steps.map((st) => st.approval_preference),
      ])
    ) {
      throw new Error(`No se puede reanudar esta automatización: ${APPROVAL_WAIT_NOT_CONNECTED_MESSAGE}`);
    }
    const blocked = steps
      .map((st) => st.action_type || '')
      .filter((a) => !EXECUTABLE_ACTION_TYPES.has(a));
    if (blocked.length > 0) {
      throw new Error(
        `No se puede habilitar la automatización porque contiene acciones no integradas en el motor: ${blocked.join(', ')}`
      );
    }
  }

  const { error } = await supabase
    .from('automation_definitions')
    .update({
      status: newStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', definitionId)
    .eq('teacher_id', teacherId);

  if (error) {
    throw new Error(`Error al actualizar estado: ${error.message}`);
  }
}

/**
 * Returns recent execution history for teacher under RLS.
 */
export async function getTeacherAutomationExecutions(
  supabase: SupabaseClient,
  teacherId: string,
  limit = 20
): Promise<AutomationExecutionRecord[]> {
  const { data, error } = await supabase
    .from('automation_executions')
    .select(`
      execution_id,
      definition_id,
      trigger_identity,
      status,
      current_step,
      attempt_count,
      failure_reason,
      created_at,
      completed_at,
      automation_definitions (
        name
      )
    `)
    .eq('teacher_id', teacherId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Error al cargar historial: ${error.message}`);
  }

  return (data || []).map((row) => {
    const def = row.automation_definitions as unknown as { name?: string } | null;
    return {
      executionId: row.execution_id,
      definitionId: row.definition_id,
      definitionName: def?.name || 'Automatización',
      triggerIdentity: row.trigger_identity,
      status: row.status,
      currentStep: row.current_step,
      attemptCount: row.attempt_count,
      failureReason: row.failure_reason,
      createdAt: row.created_at,
      completedAt: row.completed_at,
      stepsCount: 1,
    };
  });
}

/**
 * Returns pending human approvals for teacher.
 */
export async function getTeacherPendingApprovals(
  supabase: SupabaseClient,
  teacherId: string
): Promise<AutomationApprovalRecord[]> {
  const { data, error } = await supabase
    .from('automation_approvals')
    .select(`
      approval_id,
      execution_id,
      execution_step_id,
      action_type,
      action_version,
      status,
      created_at,
      expires_at,
      resolved_at
    `)
    .eq('teacher_id', teacherId)
    .eq('status', 'PENDING_TEACHER_REVIEW')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Error al cargar aprobaciones: ${error.message}`);
  }

  return (data || []).map((row) => ({
    approvalId: row.approval_id,
    executionId: row.execution_id,
    executionStepId: row.execution_step_id,
    actionType: row.action_type,
    actionVersion: row.action_version,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    resolvedAt: row.resolved_at,
  }));
}

/**
 * Resolves a pending human approval (APPROVED or REJECTED).
 */
export interface ResolveApprovalResult {
  success: boolean;
  approvalId: string;
  executionId?: string;
  status?: 'APPROVED' | 'REJECTED';
  reason?: string;
}

/**
 * Resolves a pending human approval (APPROVED or REJECTED) atomically via canonical RPC.
 */
export async function resolveAutomationApproval(
  supabase: SupabaseClient,
  teacherId: string,
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<ResolveApprovalResult> {
  if (!decision || (decision !== 'APPROVED' && decision !== 'REJECTED')) {
    throw new Error('Decisión de aprobación inválida. Debe ser APPROVED o REJECTED.');
  }

  if (!approvalId || typeof approvalId !== 'string') {
    throw new Error('Identificador de aprobación inválido.');
  }

  // Invoke atomic canonical RPC profea_resolve_automation_approval
  const { data, error } = await supabase.rpc('profea_resolve_automation_approval', {
    p_approval_id: approvalId,
    p_decision: decision,
  });

  if (error) {
    // Prevent leaking raw PostgreSQL/RPC errors to teacher client
    throw new Error('No se pudo procesar la aprobación de la automatización.');
  }

  if (!data || data.success === false) {
    return {
      success: false,
      approvalId,
      reason: data?.reason || 'NOT_RESOLVABLE',
    };
  }

  return {
    success: true,
    approvalId,
    executionId: data.execution_id,
    status: data.status,
  };
}

export function simulateAutomationDryRun(
  templateId: string,
  options?: { courseName?: string }
): DryRunSimulationResult {
  const template = FLOW_TEMPLATE_REGISTRY[templateId];
  if (!template) {
    throw new Error(`Template '${templateId}' no encontrado para simulación.`);
  }

  const courseLabel = options?.courseName || 'Curso seleccionado';

  const simulatedSteps = template.action_steps.map((step) => {
    let simulatedOutput = 'Borrador generado en memoria.';
    if (step.action_type === 'alert.create_teacher_alert') {
      simulatedOutput = `Alerta pedagógica en /app/alertas para ${courseLabel}.`;
    } else if (step.action_type === 'task.create_teacher_task') {
      simulatedOutput = `Tarea creada en /app/pendientes para dar seguimiento al estudiante.`;
    } else if (step.action_type.startsWith('communication.')) {
      simulatedOutput = `Borrador editable preparado en /app/comunicaciones listo para revisión docente.`;
    }

    return {
      stepId: step.step_id,
      actionType: step.action_type,
      actionDescription: ACTION_LABELS[step.action_type] || step.action_type,
      requiresApproval: template.approval_preference === 'ALWAYS_HUMAN_APPROVAL',
      simulatedOutput,
    };
  });

  return {
    templateId,
    name: template.name,
    trigger: {
      family: template.trigger_family,
      type: template.trigger_config.trigger_type,
      description: describeTrigger(template),
    },
    conditionSummary:
      template.condition_tree.node_type === 'GROUP' && template.condition_tree.children.length > 0
        ? `Evalúa ${template.condition_tree.children.length} condición(es) pedagógica(s).`
        : 'Se evalúa inmediatamente al ocurrir el evento.',
    simulatedSteps,
    requiresHumanReview: template.approval_preference === 'ALWAYS_HUMAN_APPROVAL',
    safetyGuarantees: [
      'Zero llamadas externas a WhatsApp durante la simulación.',
      'Cero envío de correos electrónicos automáticos no autorizados.',
      'Protección docente activa (Safe-Off): nada se procesa sin tu autorización previa.',
      'Sin mutación de datos reales en la base de datos.',
      'Revisión y aprobación humana garantizada antes de cualquier contacto.',
    ],
  };
}
