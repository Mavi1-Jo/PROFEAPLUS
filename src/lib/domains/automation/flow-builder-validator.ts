/**
 * PROFE A+ — Flow Builder Graph Validator
 * Rigorous client- and server-side graph diagnostics.
 * Prevents invalid states, loops, orphan nodes, unintegrated actions, and ensures safe-off/approvals.
 */

import { isTriggerEngineConnected, ENGINE_NOT_CONNECTED_MESSAGE,
  APPROVAL_WAIT_NOT_CONNECTED_MESSAGE,
  isApprovalWaitMissing } from '@/lib/automation/engine/engine-connection';
import { RUNTIME_FED_CONDITION_FIELDS, CONDITION_WITHOUT_DATA_MESSAGE } from '@/lib/automation/engine/condition-facts';
import { getActionMetadata } from '@/lib/automation/registries/action-registry';
import { CONDITION_FIELD_REGISTRY } from '@/lib/automation/registries/condition-field-registry';
import {
  FlowBuilderGraph,
  FlowValidationResult,
  FlowValidationIssue,
  FlowBuilderNode,
} from './flow-builder-types';

// Executable actions supported with physical runtime adapters
export const EXECUTABLE_ACTION_TYPES = new Set<string>([
  'alert.create_teacher_alert',
  'communication.draft_course_message',
  'communication.draft_guardian_message',
  'communication.draft_family_notification',
  'communication.send_reminder',
  'task.create_teacher_task',
]);

/**
 * Validates a FlowBuilderGraph for structural correctness and executable safety.
 */
export function validateFlowBuilderGraph(
  graph: FlowBuilderGraph,
  options?: { requireCanEnable?: boolean }
): FlowValidationResult {
  const issues: FlowValidationIssue[] = [];
  let hasUnconnectedTrigger = false;
  let hasApprovalWaitMissing = false;
  let hasConditionWithoutData = false;

  // 1. Check Name
  if (!graph.name || graph.name.trim().length === 0) {
    issues.push({
      code: 'NAME_REQUIRED',
      severity: 'ERROR',
      message: 'El flujo debe tener un nombre identificable.',
      pedagogicalTip: 'Usa un nombre claro como "Avisar atrasos reiterados en evaluaciones".',
    });
  }

  // 2. Node ID Duplication Check
  const nodeIds = new Set<string>();
  const duplicateIds = new Set<string>();
  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      duplicateIds.add(node.id);
    }
    nodeIds.add(node.id);
  }
  if (duplicateIds.size > 0) {
    issues.push({
      code: 'DUPLICATE_NODE_ID',
      severity: 'ERROR',
      message: `Identificadores de nodo duplicados: ${Array.from(duplicateIds).join(', ')}.`,
    });
  }

  // 3. Trigger Node Count
  const triggerNodes = graph.nodes.filter((n) => n.type === 'trigger');
  if (triggerNodes.length === 0) {
    issues.push({
      code: 'TRIGGER_REQUIRED',
      severity: 'ERROR',
      message: 'El flujo necesita un Disparador inicial ("Cuando pase esto...").',
      pedagogicalTip: 'Selecciona qué evento educativo inicia la automatización.',
    });
  } else if (triggerNodes.length > 1) {
    issues.push({
      code: 'MULTIPLE_TRIGGERS_PROHIBITED',
      severity: 'ERROR',
      message: 'El flujo solo puede tener exactamente un Disparador inicial.',
    });
  } else {
    // Validate trigger data
    const trigger = triggerNodes[0];
    if (trigger.data.kind !== 'trigger') {
      issues.push({
        code: 'INVALID_TRIGGER_PAYLOAD',
        severity: 'ERROR',
        nodeId: trigger.id,
        message: 'El disparador no tiene la configuración adecuada.',
      });
    } else {
      if (
        !isTriggerEngineConnected({
          trigger_type: trigger.data.triggerType,
          event_type: trigger.data.eventType,
        })
      ) {
        hasUnconnectedTrigger = true;
        issues.push({
          code: 'TRIGGER_NOT_CONNECTED_WARNING',
          severity: 'WARNING',
          nodeId: trigger.id,
          message: `${ENGINE_NOT_CONNECTED_MESSAGE} Puedes guardarlo como borrador.`,
        });
      }
      const actionApprovals = graph.nodes.flatMap((n) =>
        n.data.kind === 'action' ? [n.data.approvalPreference] : []
      );
      if (isApprovalWaitMissing(trigger.data.triggerType, [graph.approvalPreference, ...actionApprovals])) {
        hasApprovalWaitMissing = true;
        issues.push({
          code: 'APPROVAL_WAIT_NOT_CONNECTED_WARNING',
          severity: 'WARNING',
          nodeId: trigger.id,
          message: APPROVAL_WAIT_NOT_CONNECTED_MESSAGE,
        });
      }
      if (trigger.data.triggerType === 'DOMAIN_EVENT' && !trigger.data.eventType) {
        issues.push({
          code: 'TRIGGER_EVENT_REQUIRED',
          severity: 'ERROR',
          nodeId: trigger.id,
          message: 'Debes seleccionar el tipo de evento que dispara el flujo.',
        });
      }
      if (trigger.data.triggerType === 'SCHEDULE' && !trigger.data.scheduleCron) {
        issues.push({
          code: 'TRIGGER_SCHEDULE_REQUIRED',
          severity: 'ERROR',
          nodeId: trigger.id,
          message: 'Debes definir la frecuencia programada (expresión cron o intervalo).',
        });
      }
      if (
        trigger.data.triggerType === 'STATE_CHANGE' &&
        (!trigger.data.stateChangeEntity || !trigger.data.stateChangeTo)
      ) {
        issues.push({
          code: 'TRIGGER_STATE_CHANGE_INCOMPLETE',
          severity: 'ERROR',
          nodeId: trigger.id,
          message: 'Debes configurar la entidad y el estado destino del cambio de estado.',
        });
      }
    }
  }

  // 4. Action Nodes Count & Validation
  const actionNodes = graph.nodes.filter((n) => n.type === 'action');
  if (actionNodes.length === 0) {
    issues.push({
      code: 'ACTION_REQUIRED',
      severity: 'ERROR',
      message: 'El flujo debe tener al menos un paso de Acción ("Entonces hacer...").',
      pedagogicalTip: 'Añade una acción como crear una tarea o redactar un borrador de mensaje.',
    });
  }

  let hasUnintegratedAction = false;

  for (const actionNode of actionNodes) {
    if (actionNode.data.kind !== 'action' || !actionNode.data.actionType) {
      issues.push({
        code: 'ACTION_TYPE_REQUIRED',
        severity: 'ERROR',
        nodeId: actionNode.id,
        message: 'Acción no configurada.',
      });
      continue;
    }

    const actionType = actionNode.data.actionType;
    const meta = getActionMetadata(actionType);

    if (!meta) {
      issues.push({
        code: 'INVALID_ACTION_TYPE',
        severity: 'ERROR',
        nodeId: actionNode.id,
        message: `La acción '${actionType}' no está registrada en el catálogo oficial de acciones.`,
      });
      continue;
    }

    // Check if executable
    if (!EXECUTABLE_ACTION_TYPES.has(actionType)) {
      hasUnintegratedAction = true;
      issues.push({
        code: 'UNINTEGRATED_ACTION_WARNING',
        severity: 'WARNING',
        nodeId: actionNode.id,
        message: `La acción '${actionType}' es solo de contrato (en desarrollo). Puedes guardar el flujo como borrador, pero no activarlo todavía.`,
      });
    }
  }

  // 5. Condition Nodes Validation
  const conditionNodes = graph.nodes.filter((n) => n.type === 'condition');
  for (const condNode of conditionNodes) {
    if (condNode.data.kind !== 'condition' || !condNode.data.fieldRef) {
      issues.push({
        code: 'CONDITION_FIELD_REQUIRED',
        severity: 'ERROR',
        nodeId: condNode.id,
        message: 'La condición debe especificar qué dato evaluar.',
      });
      continue;
    }

    const fieldRef = condNode.data.fieldRef;
    const fieldMeta = CONDITION_FIELD_REGISTRY[fieldRef];
    if (!fieldMeta) {
      issues.push({
        code: 'INVALID_CONDITION_FIELD',
        severity: 'ERROR',
        nodeId: condNode.id,
        message: `El campo de condición '${fieldRef}' no está registrado.`,
      });
      continue;
    }

    if (!RUNTIME_FED_CONDITION_FIELDS.has(fieldRef)) {
      hasConditionWithoutData = true;
      issues.push({
        code: 'CONDITION_WITHOUT_RUNTIME_DATA_WARNING',
        severity: 'WARNING',
        nodeId: condNode.id,
        message: CONDITION_WITHOUT_DATA_MESSAGE,
      });
    }

    if (!fieldMeta.allowed_operators.includes(condNode.data.operator)) {
      issues.push({
        code: 'INVALID_CONDITION_OPERATOR',
        severity: 'ERROR',
        nodeId: condNode.id,
        message: `El operador '${condNode.data.operator}' no es válido para el campo '${fieldRef}'.`,
      });
    }

    if (condNode.data.value === undefined || condNode.data.value === '') {
      issues.push({
        code: 'CONDITION_VALUE_REQUIRED',
        severity: 'ERROR',
        nodeId: condNode.id,
        message: 'Debes ingresar un valor de comparación para la condición.',
      });
    }
  }

  // 6. Edge & Topology Integrity
  const nodeMap = new Map<string, FlowBuilderNode>();
  graph.nodes.forEach((n) => nodeMap.set(n.id, n));

  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  graph.nodes.forEach((n) => {
    adjacency.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  for (const edge of graph.edges) {
    if (!nodeMap.has(edge.source)) {
      issues.push({
        code: 'INVALID_EDGE_SOURCE',
        severity: 'ERROR',
        message: `Conexión con origen desconocido (${edge.source}).`,
      });
      continue;
    }
    if (!nodeMap.has(edge.target)) {
      issues.push({
        code: 'INVALID_EDGE_TARGET',
        severity: 'ERROR',
        message: `Conexión con destino desconocido (${edge.target}).`,
      });
      continue;
    }
    if (edge.source === edge.target) {
      issues.push({
        code: 'SELF_LOOP_DETECTED',
        severity: 'ERROR',
        nodeId: edge.source,
        message: 'Un paso no puede conectarse consigo mismo.',
      });
      continue;
    }

    adjacency.get(edge.source)?.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
  }

  // 7. Reachability from Trigger (No Orphans)
  if (triggerNodes.length === 1 && graph.nodes.length > 1) {
    const triggerId = triggerNodes[0].id;
    const visited = new Set<string>();
    const queue = [triggerId];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (!visited.has(curr)) {
        visited.add(curr);
        const neighbors = adjacency.get(curr) || [];
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) {
            queue.push(neighbor);
          }
        }
      }
    }

    for (const node of graph.nodes) {
      if (!visited.has(node.id)) {
        issues.push({
          code: 'ORPHAN_NODE_DETECTED',
          severity: 'WARNING',
          nodeId: node.id,
          message: `El paso '${node.title}' no está conectado con la secuencia principal.`,
          pedagogicalTip: 'Conecta este paso con una línea desde el paso anterior o elimínalo si no lo necesitas.',
        });
      }
    }
  }

  // 8. Cycle Detection (DFS)
  const visiting = new Set<string>();
  const visitedGlobal = new Set<string>();
  let hasCycle = false;

  function dfsCycle(nodeId: string): boolean {
    visiting.add(nodeId);
    const neighbors = adjacency.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (visiting.has(neighbor)) {
        return true;
      }
      if (!visitedGlobal.has(neighbor)) {
        if (dfsCycle(neighbor)) return true;
      }
    }
    visiting.delete(nodeId);
    visitedGlobal.add(nodeId);
    return false;
  }

  for (const node of graph.nodes) {
    if (!visitedGlobal.has(node.id)) {
      if (dfsCycle(node.id)) {
        hasCycle = true;
        break;
      }
    }
  }

  if (hasCycle) {
    issues.push({
      code: 'CYCLE_DETECTED',
      severity: 'ERROR',
      message: 'Se detectó un ciclo o bucle infinito en el flujo. Las automatizaciones deben ser lineales o en árbol sin retorno.',
    });
  }

  const hasErrors = issues.some((i) => i.severity === 'ERROR');
  const canEnable = !hasErrors && !hasUnintegratedAction && !hasUnconnectedTrigger && !hasApprovalWaitMissing && !hasConditionWithoutData;

  if (options?.requireCanEnable && !canEnable) {
    if ((hasUnintegratedAction || hasUnconnectedTrigger || hasApprovalWaitMissing || hasConditionWithoutData) && !hasErrors) {
      issues.push({
        code: 'ACTIVATION_BLOCKED',
        severity: 'ERROR',
        message: hasUnintegratedAction
          ? 'No es posible activar este flujo porque contiene acciones no integradas en el motor físico.'
          : hasUnconnectedTrigger
            ? 'No es posible activar este flujo porque su inicio aún no se ejecuta solo en Profe A+.'
            : hasApprovalWaitMissing
              ? 'No es posible activar este flujo porque pide tu aprobación y los flujos automáticos aún no esperan esa aprobación.'
              : 'No es posible activar este flujo porque una condición usa un dato que aún no está disponible al ejecutarse sola.',
      });
    }
  }

  return {
    valid: !hasErrors,
    canEnable,
    issues,
  };
}
