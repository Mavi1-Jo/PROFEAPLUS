/**
 * PROFE A+ — Flow Builder Visual Canvas / Sequence Editor Types
 * Aligned with Prompt Maestro v18 §127–128, §136, AE1-P0 Foundation
 * Supports visual graph representation, canonical engine serialization, and validation diagnostics.
 */

import {
  Trigger,
  DomainEventType,
  ConditionNode,
  ConditionFieldRef,
  ConditionLeafOperator,
  ActionType,
  ActionStepDefinition,
  ApprovalPreference,
} from '@/lib/automation/types';

export type FlowBuilderNodeType = 'trigger' | 'condition' | 'action';

export interface FlowBuilderTriggerData {
  triggerType: 'DOMAIN_EVENT' | 'SCHEDULE' | 'STATE_CHANGE' | 'MANUAL';
  eventType?: DomainEventType;
  scheduleCron?: string;
  scheduleTimezone?: string;
  stateChangeEntity?: string;
  stateChangeFrom?: string | null;
  stateChangeTo?: string;
  teacherFriendlyLabel?: string;
}

export interface FlowBuilderConditionData {
  fieldRef: ConditionFieldRef;
  operator: ConditionLeafOperator;
  value: string | number | boolean;
  teacherFriendlyLabel?: string;
}

export interface FlowBuilderActionData {
  actionType: ActionType;
  actionVersion: string;
  inputMapping: Record<string, unknown>;
  approvalPreference: ApprovalPreference;
  teacherFriendlyLabel?: string;
  courseId?: string | null;
}

export type FlowBuilderNodeData =
  | ({ kind: 'trigger' } & FlowBuilderTriggerData)
  | ({ kind: 'condition' } & FlowBuilderConditionData)
  | ({ kind: 'action' } & FlowBuilderActionData);

export interface FlowBuilderNode {
  id: string;
  type: FlowBuilderNodeType;
  title: string;
  description?: string;
  stepOrder: number;
  position: { x: number; y: number };
  data: FlowBuilderNodeData;
}

export interface FlowBuilderEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface FlowBuilderGraph {
  name: string;
  description: string;
  nodes: FlowBuilderNode[];
  edges: FlowBuilderEdge[];
  approvalPreference: ApprovalPreference;
}

export type ValidationSeverity = 'ERROR' | 'WARNING';

export interface FlowValidationIssue {
  code: string;
  severity: ValidationSeverity;
  nodeId?: string;
  message: string;
  pedagogicalTip?: string;
}

export interface FlowValidationResult {
  valid: boolean;
  canEnable: boolean;
  issues: FlowValidationIssue[];
}

export interface TeacherTriggerOption {
  type: 'DOMAIN_EVENT' | 'SCHEDULE' | 'STATE_CHANGE' | 'MANUAL';
  eventType?: DomainEventType;
  title: string;
  description: string;
  iconName: string;
  category: 'EVALUACION' | 'ASISTENCIA' | 'PLANIFICACION' | 'PROGRAMADO' | 'GENERAL';
}

export interface TeacherConditionOption {
  fieldRef: ConditionFieldRef;
  title: string;
  description: string;
  valueType: 'number' | 'string' | 'boolean';
  supportedOperators: Array<{ operator: ConditionLeafOperator; label: string }>;
  suggestedValues?: Array<{ label: string; value: string | number | boolean }>;
}

export interface TeacherActionOption {
  actionType: ActionType;
  title: string;
  description: string;
  category: 'COMUNICACION' | 'ALERTA' | 'TAREA' | 'EVALUACION' | 'DOCUMENTO';
  isExecutable: boolean;
  requiresApproval: boolean;
  defaultInputs?: Record<string, unknown>;
}
