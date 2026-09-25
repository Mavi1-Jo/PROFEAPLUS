"use client";

import React from "react";
import { X, Settings, ShieldCheck, HelpCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  FlowBuilderNode,
  FlowBuilderTriggerData,
  FlowBuilderConditionData,
  FlowBuilderActionData,
} from "@/lib/domains/automation/flow-builder-types";
import { DomainEventType, ConditionFieldRef, ConditionLeafOperator, ApprovalPreference } from "@/lib/automation/types";

interface FlowNodeInspectorProps {
  node: FlowBuilderNode | null;
  courses?: Array<{ id: string; name: string }>;
  className?: string;
  onClose: () => void;
  onUpdateNode: (nodeId: string, updates: Partial<FlowBuilderNode>) => void;
  onDeleteNode: (nodeId: string) => void;
}

const DOMAIN_EVENT_OPTIONS: Array<{ value: DomainEventType; label: string; desc: string }> = [
  {
    value: "assessment.graded",
    label: "Evaluación calificada",
    desc: "Este flujo comienza cada vez que registras una calificación en el libro de notas.",
  },
  {
    value: "absence.detected",
    label: "Inasistencia registrada",
    desc: "Comienza cuando un estudiante figura ausente en una evaluación o clase.",
  },
  {
    value: "task.overdue",
    label: "Tarea docente vencida",
    desc: "Comienza cuando expira el plazo previsto para una tarea del profesor.",
  },
  {
    value: "monthly_plan.approved",
    label: "Planificación mensual aprobada",
    desc: "Comienza cuando apruebas una unidad didáctica mensual.",
  },
  {
    value: "low_performance.detected",
    label: "Alerta de bajo rendimiento",
    desc: "Comienza cuando Profe A+ detecta señales de bajo rendimiento.",
  },
  {
    value: "test_prep.created",
    label: "Prueba creada",
    desc: "Comienza cuando se crea una nueva evaluación formativa o sumativa.",
  },
];

export function FlowNodeInspector({
  node,
  courses = [],
  className,
  onClose,
  onUpdateNode,
  onDeleteNode,
}: FlowNodeInspectorProps) {
  if (!node) return null;

  const isTrigger = node.type === "trigger";
  const isCondition = node.type === "condition";
  const isAction = node.type === "action";

  return (
    <aside
      aria-label="Panel de configuración del paso"
      className={className ?? "w-80 border-l bg-card flex flex-col h-full overflow-y-auto"}
      data-testid="flow-node-inspector"
    >
      {/* Header */}
      <div className="p-3 sm:p-4 border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-primary" />
          <h3 className="text-xs font-bold text-foreground">Configurar paso</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="lg:hidden text-2xs h-7 px-2.5 gap-1 text-muted-foreground hover:text-foreground"
            onClick={onClose}
            aria-label="Volver al flujo"
          >
            ← Volver al flujo
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden lg:flex w-7 h-7 text-muted-foreground hover:text-foreground"
            onClick={onClose}
            aria-label="Cerrar inspector"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4 flex-1 text-xs">
        {/* Node Title */}
        <div className="space-y-1.5">
          <Label htmlFor="node-title-input" className="text-2xs font-semibold text-muted-foreground uppercase">
            Nombre del paso
          </Label>
          <Input
            id="node-title-input"
            data-testid="inspector-node-title"
            value={node.title}
            onChange={(e) => onUpdateNode(node.id, { title: e.target.value })}
            className="text-xs h-8"
          />
        </div>

        {/* TRIGGER SPECIFIC CONFIG */}
        {isTrigger && (
          <div className="space-y-3 pt-2 border-t">
            <Label className="text-2xs font-semibold text-muted-foreground uppercase">
              ¿Cuándo iniciar este flujo?
            </Label>
            <div className="space-y-2">
              {DOMAIN_EVENT_OPTIONS.map((opt) => {
                const triggerData = node.data as { kind: "trigger" } & FlowBuilderTriggerData;
                const isSelected =
                  triggerData.triggerType === "DOMAIN_EVENT" && triggerData.eventType === opt.value;

                return (
                  <div
                    key={opt.value}
                    role="button"
                    tabIndex={0}
                    data-testid={`trigger-opt-${opt.value}`}
                    onClick={() => {
                      onUpdateNode(node.id, {
                        title: opt.label,
                        data: {
                          ...triggerData,
                          triggerType: "DOMAIN_EVENT",
                          eventType: opt.value,
                          teacherFriendlyLabel: opt.desc,
                        },
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onUpdateNode(node.id, {
                          title: opt.label,
                          data: {
                            ...triggerData,
                            triggerType: "DOMAIN_EVENT",
                            eventType: opt.value,
                            teacherFriendlyLabel: opt.desc,
                          },
                        });
                      }
                    }}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5 font-semibold text-primary"
                        : "hover:bg-muted/50 text-foreground"
                    }`}
                  >
                    <p className="text-xs">{opt.label}</p>
                    <p className="text-2xs text-muted-foreground mt-0.5 font-normal">
                      {opt.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CONDITION SPECIFIC CONFIG */}
        {isCondition && (
          <div className="space-y-3 pt-2 border-t">
            <Label className="text-2xs font-semibold text-muted-foreground uppercase">
              ¿Qué condición debe cumplirse?
            </Label>
            {(() => {
              const condData = node.data as { kind: "condition" } & FlowBuilderConditionData;

              return (
                <div className="space-y-3">
                  <div>
                    <Label className="text-2xs text-muted-foreground">Operador</Label>
                    <select
                      data-testid="inspector-condition-operator"
                      className="w-full mt-1 border rounded-md px-2 py-1.5 text-xs bg-background text-foreground"
                      value={condData.operator}
                      onChange={(e) => {
                        onUpdateNode(node.id, {
                          data: {
                            ...condData,
                            operator: e.target.value as ConditionLeafOperator,
                          },
                        });
                      }}
                    >
                      <option value="less_than">Menor que (&lt;)</option>
                      <option value="greater_than_or_equal">Mayor o igual (&gt;=)</option>
                      <option value="equals">Igual a (=)</option>
                      <option value="greater_than">Mayor que (&gt;)</option>
                      <option value="less_than_or_equal">Menor o igual (&lt;=)</option>
                      <option value="not_equals">Distinto de (!=)</option>
                    </select>
                  </div>

                  <div>
                    <Label className="text-2xs text-muted-foreground">Valor de comparación</Label>
                    <Input
                      data-testid="inspector-condition-value"
                      value={condData.value !== undefined ? String(condData.value) : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const num = Number(val);
                        onUpdateNode(node.id, {
                          data: {
                            ...condData,
                            value: !isNaN(num) && val.trim() !== "" ? num : val,
                          },
                        });
                      }}
                      placeholder="Ej: 4.0 o 60"
                      className="text-xs h-8 mt-1"
                    />
                    <p className="text-2xs text-muted-foreground mt-1">
                      Ej: ingresa 4.0 para nota chilena o 60 para porcentaje de logro.
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ACTION SPECIFIC CONFIG */}
        {isAction && (
          <div className="space-y-3 pt-2 border-t">
            <Label className="text-2xs font-semibold text-muted-foreground uppercase">
              ¿Qué debe preparar Profe A+?
            </Label>
            {(() => {
              const actionData = node.data as { kind: "action" } & FlowBuilderActionData;

              return (
                <div className="space-y-3">
                  <div>
                    <Label className="text-2xs text-muted-foreground">Modo de revisión</Label>
                    <select
                      data-testid="inspector-action-approval"
                      className="w-full mt-1 border rounded-md px-2 py-1.5 text-xs bg-background text-foreground"
                      value={actionData.approvalPreference}
                      onChange={(e) => {
                        onUpdateNode(node.id, {
                          data: {
                            ...actionData,
                            approvalPreference: e.target.value as ApprovalPreference,
                          },
                        });
                      }}
                    >
                      <option value="ALWAYS_HUMAN_APPROVAL">
                        Revisión docente previa obligatoria (Recomendado)
                      </option>
                      <option value="AUTO_ALLOWED">
                        Ejecución automática directa (Solo acciones internas)
                      </option>
                    </select>
                  </div>

                  {actionData.actionType === "task.create_teacher_task" && (
                    <div>
                      <Label className="text-2xs text-muted-foreground">Texto de la tarea</Label>
                      <Input
                        data-testid="inspector-task-text"
                        value={(actionData.inputMapping?.task_text as string) || ""}
                        onChange={(e) => {
                          onUpdateNode(node.id, {
                            data: {
                              ...actionData,
                              inputMapping: {
                                ...actionData.inputMapping,
                                task_text: e.target.value,
                              },
                            },
                          });
                        }}
                        placeholder="Descripción o recordatorio de la tarea..."
                        className="text-xs h-8 mt-1"
                      />
                    </div>
                  )}

                  {actionData.actionType === "alert.create_teacher_alert" && (
                    <div className="space-y-2">
                      <div>
                        <Label className="text-2xs text-muted-foreground">Título de la alerta</Label>
                        <Input
                          data-testid="inspector-alert-title"
                          value={(actionData.inputMapping?.title as string) || ""}
                          onChange={(e) => {
                            onUpdateNode(node.id, {
                              data: {
                                ...actionData,
                                inputMapping: {
                                  ...actionData.inputMapping,
                                  title: e.target.value,
                                },
                              },
                            });
                          }}
                          placeholder="Título para el panel..."
                          className="text-xs h-8 mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-2xs text-muted-foreground">Mensaje de la alerta</Label>
                        <Input
                          data-testid="inspector-alert-message"
                          value={(actionData.inputMapping?.message as string) || ""}
                          onChange={(e) => {
                            onUpdateNode(node.id, {
                              data: {
                                ...actionData,
                                inputMapping: {
                                  ...actionData.inputMapping,
                                  message: e.target.value,
                                },
                              },
                            });
                          }}
                          placeholder="Detalle de la alerta..."
                          className="text-xs h-8 mt-1"
                        />
                      </div>
                    </div>
                  )}

                  {courses.length > 0 && (
                    <div>
                      <Label className="text-2xs text-muted-foreground">Asociar a curso (opcional)</Label>
                      <select
                        data-testid="inspector-action-course"
                        className="w-full mt-1 border rounded-md px-2 py-1.5 text-xs bg-background text-foreground"
                        value={actionData.courseId || ""}
                        onChange={(e) => {
                          onUpdateNode(node.id, {
                            data: {
                              ...actionData,
                              courseId: e.target.value || null,
                            },
                          });
                        }}
                      >
                        <option value="">-- Todos los cursos del docente --</option>
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="p-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-2xs text-blue-800 dark:text-blue-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                      Garantía Ética y Legal
                    </div>
                    <p>
                      Ningún mensaje o calificación sensible se despacha externamente sin que un docente lo revise y confirme primero.
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Footer */}
      {!isTrigger && (
        <div className="p-4 border-t bg-muted/20">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="w-full text-xs gap-1.5"
            data-testid="inspector-delete-node"
            onClick={() => onDeleteNode(node.id)}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Eliminar este paso
          </Button>
        </div>
      )}
    </aside>
  );
}
