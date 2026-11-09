/**
 * PROFE A+ — Flow Builder Service & Serialization
 * Translates between visual FlowBuilderGraph and canonical database records.
 * Provides custom flow lifecycle: create, save draft, activate, edit, and template cloning.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import {
  Trigger,
  ConditionNode,
  ActionStepDefinition,
  ApprovalPreference,
  DomainEventType,
  ActionType,
  ConditionFieldRef,
  ConditionLeafOperator,
} from '@/lib/automation/types';
import { FLOW_TEMPLATE_REGISTRY } from '@/lib/automation/registries/flow-template-registry';
import {
  FlowBuilderGraph,
  FlowBuilderNode,
  FlowBuilderEdge,
} from './flow-builder-types';
import { validateFlowBuilderGraph, EXECUTABLE_ACTION_TYPES } from './flow-builder-validator';
import { FULL_ACTION_REGISTRY } from '@/lib/automation/registries/action-registry';

export interface CanvasLayoutMetadata {
  nodes: Array<{
    id: string;
    type: string;
    title: string;
    description?: string;
    stepOrder: number;
    position: { x: number; y: number };
    data: Record<string, unknown>;
  }>;
  edges: FlowBuilderEdge[];
}

/**
 * Converts a visual FlowBuilderGraph into canonical Automation Engine V2 structures.
 */
export function graphToAutomationContracts(graph: FlowBuilderGraph): {
  trigger: Trigger;
  conditionTree: ConditionNode;
  actionSteps: ActionStepDefinition[];
  approvalPreference: ApprovalPreference;
  canvasLayout: CanvasLayoutMetadata;
} {
  const triggerNode = graph.nodes.find((n) => n.type === 'trigger');
  if (!triggerNode || triggerNode.data.kind !== 'trigger') {
    throw new Error('El grafo debe tener un nodo Disparador válido.');
  }

  const tData = triggerNode.data;
  let rawTrigger: Trigger;

  if (tData.triggerType === 'DOMAIN_EVENT') {
    rawTrigger = {
      trigger_type: 'DOMAIN_EVENT',
      event_type: tData.eventType || 'assessment.graded',
    };
  } else if (tData.triggerType === 'SCHEDULE') {
    rawTrigger = {
      trigger_type: 'SCHEDULE',
      schedule_policy: {
        expression: tData.scheduleCron || '0 8 * * 1',
        timezone: tData.scheduleTimezone || 'America/Santiago',
        dst_semantics: 'WALL_CLOCK_TIME',
        missed_run_policy: 'SKIP_MISSED_RUNS',
        overlap_policy: 'DISCARD_NEW',
        occurrence_identity_strategy: 'SCHEDULED_TIME_BUCKET',
      },
    };
  } else if (tData.triggerType === 'STATE_CHANGE') {
    rawTrigger = {
      trigger_type: 'STATE_CHANGE',
      state_change_policy: {
        entity_type: tData.stateChangeEntity || 'assessment',
        from_status: tData.stateChangeFrom || null,
        to_status: tData.stateChangeTo || 'graded',
      },
    };
  } else {
    rawTrigger = {
      trigger_type: 'MANUAL',
      manual_request_id: crypto.randomUUID(),
    };
  }

  // Preserve visual layout for lossless reloading
  const canvasLayout: CanvasLayoutMetadata = {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      description: n.description,
      stepOrder: n.stepOrder,
      position: n.position,
      data: n.data as unknown as Record<string, unknown>,
    })),
    edges: graph.edges,
  };

  // Convert conditions
  const conditionNodes = graph.nodes.filter((n) => n.type === 'condition');
  let conditionTree: ConditionNode;

  if (conditionNodes.length === 0) {
    // Default pass-through condition group
    conditionTree = {
      node_type: 'GROUP',
      operator: 'AND',
      children: [],
    };
  } else if (conditionNodes.length === 1 && conditionNodes[0].data.kind === 'condition') {
    const c = conditionNodes[0].data;
    conditionTree = {
      node_type: 'LEAF',
      field_ref: c.fieldRef,
      operator: c.operator,
      value: c.value,
    };
  } else {
    conditionTree = {
      node_type: 'GROUP',
      operator: 'AND',
      children: conditionNodes
        .filter((n) => n.data.kind === 'condition')
        .map((n) => {
          const c = n.data as Extract<typeof n.data, { kind: 'condition' }>;
          return {
            node_type: 'LEAF' as const,
            field_ref: c.fieldRef,
            operator: c.operator,
            value: c.value,
          };
        }),
    };
  }

  // Convert action steps in sequence order
  const actionNodes = graph.nodes
    .filter((n) => n.type === 'action')
    .sort((a, b) => a.stepOrder - b.stepOrder);

  const defaultActionInputs: Record<string, Record<string, unknown>> = {
    'task.create_teacher_task': { task_text: 'Revisar seguimiento y acompañamiento pedagógico' },
    'alert.create_teacher_alert': {
      title: 'Alerta de flujo docente',
      message: 'Alerta generada automáticamente por regla.',
      severity: 'INFO',
    },
    'communication.draft_guardian_message': {
      student_id: 'default_student',
      topic: 'Seguimiento pedagógico',
    },
    'reinforcement.draft_exercises': {
      student_id: 'default_student',
      objective_id: 'default_objective',
    },
    'test_prep.generate_formative_quiz': {
      course_id: 'default_course',
      topic: 'Evaluación formativa',
    },
  };

  const actionSteps: ActionStepDefinition[] = actionNodes.map((an, idx) => {
    if (an.data.kind !== 'action') {
      throw new Error(`Nodo de acción ${an.id} inválido.`);
    }
    const aData = an.data;
    const baseDefaults = defaultActionInputs[aData.actionType] || {};
    const inputMapping = {
      ...baseDefaults,
      ...(aData.inputMapping || {}),
    };

    return {
      step_id: `step_${idx + 1}_${an.id}`,
      action_type: aData.actionType,
      action_version: aData.actionVersion || '1.0.0',
      input_mapping: inputMapping,
      approval_preference: aData.approvalPreference || 'ALWAYS_HUMAN_APPROVAL',
      on_failure: 'HALT',
    };
  });

  return {
    trigger: rawTrigger,
    conditionTree,
    actionSteps,
    approvalPreference: graph.approvalPreference || 'ALWAYS_HUMAN_APPROVAL',
    canvasLayout,
  };
}

/**
 * Reconstructs a FlowBuilderGraph from a saved AutomationDefinition and Version.
 */
export function automationContractsToGraph(
  definitionName: string,
  definitionDescription: string | null,
  versionRow: {
    trigger: Record<string, unknown>;
    condition_tree: Record<string, unknown>;
    action_steps: Record<string, unknown>[];
    approval_preference: string;
    canvas_layout?: unknown;
  }
): FlowBuilderGraph {
  const triggerObj = versionRow.trigger as Record<string, unknown> & {
    _canvas_layout?: CanvasLayoutMetadata;
  };

  const layout = (versionRow.canvas_layout || triggerObj?._canvas_layout) as
    | CanvasLayoutMetadata
    | undefined;

  // If saved with visual layout metadata, restore exactly
  if (layout && Array.isArray(layout.nodes)) {
    return {
      name: definitionName,
      description: definitionDescription || '',
      nodes: (layout.nodes as unknown) as FlowBuilderNode[],
      edges: layout.edges || [],
      approvalPreference: (versionRow.approval_preference as ApprovalPreference) || 'ALWAYS_HUMAN_APPROVAL',
    };
  }

  // Fallback: Synthesize graph from canonical contracts
  const nodes: FlowBuilderNode[] = [];
  const edges: FlowBuilderEdge[] = [];

  // Trigger Node
  const triggerType = (triggerObj.trigger_type as string) || 'MANUAL';
  nodes.push({
    id: 'node-trigger-1',
    type: 'trigger',
    title: 'Disparador Inicial',
    description: `Activado por ${triggerType}`,
    stepOrder: 1,
    position: { x: 250, y: 50 },
    data: {
      kind: 'trigger',
      triggerType: triggerType as 'DOMAIN_EVENT' | 'SCHEDULE' | 'STATE_CHANGE' | 'MANUAL',
      eventType: triggerObj.event_type as DomainEventType | undefined,
    },
  });

  let lastNodeId = 'node-trigger-1';
  let yPos = 180;
  let order = 2;

  // Condition Node
  const condTree = versionRow.condition_tree;
  if (condTree && condTree.node_type === 'LEAF') {
    const condNodeId = 'node-condition-1';
    nodes.push({
      id: condNodeId,
      type: 'condition',
      title: 'Condición',
      description: `Evalúa ${condTree.field_ref}`,
      stepOrder: order++,
      position: { x: 250, y: yPos },
      data: {
        kind: 'condition',
        fieldRef: condTree.field_ref as ConditionFieldRef,
        operator: condTree.operator as ConditionLeafOperator,
        value: condTree.value as string | number | boolean,
      },
    });
    edges.push({
      id: `edge-${lastNodeId}-${condNodeId}`,
      source: lastNodeId,
      target: condNodeId,
      label: 'Siguiente',
    });
    lastNodeId = condNodeId;
    yPos += 130;
  }

  // Action Nodes
  const actions = versionRow.action_steps || [];
  actions.forEach((act, idx) => {
    const actionNodeId = `node-action-${idx + 1}`;
    nodes.push({
      id: actionNodeId,
      type: 'action',
      title: `Paso ${idx + 1}: ${act.action_type}`,
      description: 'Acción automatizada',
      stepOrder: order++,
      position: { x: 250, y: yPos },
      data: {
        kind: 'action',
        actionType: act.action_type as ActionType,
        actionVersion: (act.action_version as string) || '1.0.0',
        inputMapping: (act.input_mapping as Record<string, unknown>) || {},
        approvalPreference: (act.approval_preference as ApprovalPreference) || 'ALWAYS_HUMAN_APPROVAL',
      },
    });
    edges.push({
      id: `edge-${lastNodeId}-${actionNodeId}`,
      source: lastNodeId,
      target: actionNodeId,
      label: 'Siguiente',
    });
    lastNodeId = actionNodeId;
    yPos += 130;
  });

  return {
    name: definitionName,
    description: definitionDescription || '',
    nodes,
    edges,
    approvalPreference: (versionRow.approval_preference as ApprovalPreference) || 'ALWAYS_HUMAN_APPROVAL',
  };
}

/**
 * Saves a custom flow created in the Flow Builder.
 */
export async function saveCustomFlowDefinition(
  supabase: SupabaseClient,
  teacherId: string,
  params: {
    definitionId?: string;
    name: string;
    description?: string | null;
    graph: FlowBuilderGraph;
    status?: 'DRAFT' | 'ENABLED' | 'PAUSED';
  },
  statusOverride?: 'DRAFT' | 'ENABLED' | 'PAUSED'
): Promise<{ definitionId: string; versionId: string; status: string }> {
  const desiredStatus = statusOverride || params.status || 'DRAFT';

  // Run validation
  const validation = validateFlowBuilderGraph(params.graph, {
    requireCanEnable: desiredStatus === 'ENABLED',
  });

  if (desiredStatus === 'ENABLED' && !validation.canEnable) {
    const errorMessages = validation.issues
      .filter((i) => i.severity === 'ERROR')
      .map((i) => i.message)
      .join(' ');
    throw new Error(`No es posible activar este flujo: ${errorMessages}`);
  }

  // Convert graph to contracts
  const contracts = graphToAutomationContracts(params.graph);

  let activeDefId: string;

  if (params.definitionId) {
    // Verify ownership
    const { data: existing, error: findErr } = await supabase
      .from('automation_definitions')
      .select('id, teacher_id')
      .eq('id', params.definitionId)
      .eq('teacher_id', teacherId)
      .single();

    if (findErr || !existing) {
      throw new Error('La automatización no existe o no tienes permiso para modificarla.');
    }

    // Update definition record
    await supabase
      .from('automation_definitions')
      .update({
        name: params.name,
        description: params.description || null,
        canvas_layout: contracts.canvasLayout,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.definitionId)
      .eq('teacher_id', teacherId);

    activeDefId = params.definitionId;
  } else {
    // Insert new definition in DRAFT status first
    const { data: newDef, error: defErr } = await supabase
      .from('automation_definitions')
      .insert({
        ownership_scope: `teacher:${teacherId}`,
        teacher_id: teacherId,
        name: params.name,
        description: params.description || null,
        status: 'DRAFT',
        canvas_layout: contracts.canvasLayout,
      })
      .select('id')
      .single();

    if (defErr || !newDef) {
      throw new Error(`Error al crear automatización: ${defErr?.message || 'Error desconocido'}`);
    }
    activeDefId = newDef.id;
  }

  // Calculate next version number
  const { data: versions } = await supabase
    .from('automation_definition_versions')
    .select('version_number')
    .eq('definition_id', activeDefId)
    .order('version_number', { ascending: false })
    .limit(1);

  const nextVersionNumber = ((versions || [])[0]?.version_number || 0) + 1;

  // Insert version
  const { data: newVer, error: verErr } = await supabase
    .from('automation_definition_versions')
    .insert({
      definition_id: activeDefId,
      version_number: nextVersionNumber,
      template_id: null, // Custom flow
      template_version: null,
      template_registry_version: null,
      trigger: contracts.trigger,
      condition_tree: contracts.conditionTree,
      action_steps: contracts.actionSteps,
      approval_preference: contracts.approvalPreference,
      canvas_layout: contracts.canvasLayout,
      created_by: teacherId,
    })
    .select('id')
    .single();

  if (verErr || !newVer) {
    throw new Error(`Error al guardar versión del flujo: ${verErr?.message || 'Error desconocido'}`);
  }

  // Point current_version_id and update status
  const { error: updateDefErr } = await supabase
    .from('automation_definitions')
    .update({
      current_version_id: newVer.id,
      status: desiredStatus,
      canvas_layout: contracts.canvasLayout,
      updated_at: new Date().toISOString(),
    })
    .eq('id', activeDefId)
    .eq('teacher_id', teacherId);

  if (updateDefErr) {
    throw new Error(`Error al actualizar estado del flujo: ${updateDefErr.message}`);
  }

  return {
    definitionId: activeDefId,
    versionId: newVer.id,
    status: desiredStatus,
  };
}

/**
 * Retrieves a custom flow and reconstructs its FlowBuilderGraph.
 */
export async function getCustomFlowDefinition(
  supabase: SupabaseClient,
  teacherId: string,
  definitionId: string
): Promise<{
  definitionId: string;
  name: string;
  description: string | null;
  status: string;
  graph: FlowBuilderGraph;
}> {
  const { data: def, error: defErr } = await supabase
    .from('automation_definitions')
    .select('id, name, description, status, current_version_id')
    .eq('id', definitionId)
    .eq('teacher_id', teacherId)
    .single();

  if (defErr || !def) {
    throw new Error('La automatización no existe o no tienes permiso para acceder a ella.');
  }

  if (!def.current_version_id) {
    throw new Error('La automatización no tiene versiones activas.');
  }

  const { data: ver, error: verErr } = await supabase
    .from('automation_definition_versions')
    .select('trigger, condition_tree, action_steps, approval_preference, canvas_layout')
    .eq('id', def.current_version_id)
    .single();

  if (verErr || !ver) {
    throw new Error('Versión de automatización no encontrada.');
  }

  const graph = automationContractsToGraph(def.name, def.description, ver);

  return {
    definitionId: def.id,
    name: def.name,
    description: def.description,
    status: def.status,
    graph,
  };
}

/**
 * Converts a catalog template into an editable FlowBuilderGraph.
 * Satisfies §127 template-to-custom flow requirement.
 */
export function templateToCustomFlowGraph(templateId: string): FlowBuilderGraph {
  const template =
    FLOW_TEMPLATE_REGISTRY[templateId] ||
    Object.values(FLOW_TEMPLATE_REGISTRY).find(
      (t) => t.template_id === templateId || t.name === templateId
    );
  if (!template) {
    throw new Error(`Plantilla '${templateId}' no encontrada.`);
  }

  return automationContractsToGraph(
    `${template.name} (Personalizado)`,
    template.description,
    {
      trigger: template.trigger_config as unknown as Record<string, unknown>,
      condition_tree: template.condition_tree as unknown as Record<string, unknown>,
      action_steps: template.action_steps as unknown as Record<string, unknown>[],
      approval_preference: template.approval_preference,
    }
  );
}

export interface PaletteActionItem {
  actionType: ActionType;
  title: string;
  description: string;
  category: 'COMUNICACION' | 'ALERTA' | 'TAREA' | 'PEDAGOGICO';
  isExecutable: boolean;
}

const ACTION_DESCRIPTIONS: Record<
  string,
  { title: string; description: string; category: PaletteActionItem['category'] }
> = {
  'alert.create_teacher_alert': {
    title: 'Crear alerta en el dashboard',
    description: 'Notifica al docente sobre bajas calificaciones, atrasos o inasistencias en el centro de alertas.',
    category: 'ALERTA',
  },
  'task.create_teacher_task': {
    title: 'Crear tarea pendiente de seguimiento',
    description: 'Crea una tarea en la lista del docente para revisar o coordinar con fecha sugerida.',
    category: 'TAREA',
  },
  'communication.draft_guardian_message': {
    title: 'Redactar mensaje personalizado al apoderado',
    description: 'Genera un borrador pedagógico con IA para enviar por WhatsApp con revisión previa obligatoria.',
    category: 'COMUNICACION',
  },
  'communication.draft_course_message': {
    title: 'Redactar aviso para el curso completo',
    description: 'Prepara un comunicado general sobre evaluaciones, materiales o avisos importantes.',
    category: 'COMUNICACION',
  },
  'communication.send_reminder': {
    title: 'Preparar recordatorio por canal seguro',
    description: 'Alista un recordatorio de prueba o reunión verificando consentimiento y horario de silencio.',
    category: 'COMUNICACION',
  },
  'communication.draft_family_notification': {
    title: 'Redactar notificación a la familia',
    description: 'Prepara una notificación formal para el apoderado sobre temas académicos o de convivencia.',
    category: 'COMUNICACION',
  },
  'test_prep.generate_preparation_material': {
    title: 'Generar guía y temario de estudio',
    description: 'Genera un borrador de temario y ejercicios preparatorios basado en los OAs.',
    category: 'PEDAGOGICO',
  },
  'assessment.generate_feedback': {
    title: 'Generar retroalimentación cualitativa',
    description: 'Crea sugerencias pedagógicas personalizadas para estudiantes con rezago.',
    category: 'PEDAGOGICO',
  },
};

/**
 * Dynamically derives available actions for the Flow Builder from the canonical Action Registry.
 * Extensible: any action added to FULL_ACTION_REGISTRY is automatically recognized and surfaced.
 */
export function getFlowBuilderAvailableActions(): PaletteActionItem[] {
  const result: PaletteActionItem[] = [];

  for (const [actionKey, meta] of Object.entries(FULL_ACTION_REGISTRY)) {
    const actionType = actionKey as ActionType;
    const isExecutable = EXECUTABLE_ACTION_TYPES.has(actionType);
    const custom = ACTION_DESCRIPTIONS[actionType];

    let category: PaletteActionItem['category'] = 'PEDAGOGICO';
    const domain = (meta.functional_domain || '').toLowerCase();
    if (domain.includes('communication')) {
      category = 'COMUNICACION';
    } else if (domain.includes('alert')) {
      category = 'ALERTA';
    } else if (domain.includes('task')) {
      category = 'TAREA';
    }

    if (custom) {
      result.push({
        actionType,
        title: custom.title,
        description: custom.description,
        category: custom.category,
        isExecutable,
      });
    } else if (isExecutable) {
      result.push({
        actionType,
        title: meta.action_type.replace(/^[a-z_]+\./, '').replace(/_/g, ' '),
        description: meta.description || 'Acción de motor pedagógico',
        category,
        isExecutable: true,
      });
    }
  }

  return result;
}

