"use client";

import React from "react";
import { Zap, Clock, Bell, Sparkles } from "lucide-react";
import { FlowBuilderNode, FlowBuilderTriggerData } from "@/lib/domains/automation/flow-builder-types";

interface TriggerNodeProps {
  node: FlowBuilderNode;
}

const EVENT_LABELS: Record<string, string> = {
  "assessment.graded": "Cuando se califica una evaluación",
  "monthly_plan.approved": "Cuando se aprueba una planificación mensual",
  "pedagogical_report.approved": "Cuando se aprueba un informe pedagógico",
  "test_prep.created": "Cuando se crea una prueba o evaluación",
  "absence.detected": "Cuando se registra inasistencia a evaluación",
  "task.overdue": "Cuando una tarea docente vence",
  "low_performance.detected": "Cuando se detecta rezago o baja calificación",
  "unit.completed": "Cuando finaliza una unidad curricular",
  "syllabus.updated": "Cuando se actualiza el programa de la asignatura",
};

export function TriggerNodeView({ node }: TriggerNodeProps) {
  const data = node.data as { kind: "trigger" } & FlowBuilderTriggerData;
  const triggerType = data.triggerType;

  let icon = <Zap className="w-4 h-4 text-amber-500" />;
  let label = "Disparador personalizado";

  if (triggerType === "DOMAIN_EVENT") {
    icon = <Bell className="w-4 h-4 text-blue-500" />;
    label = data.eventType ? EVENT_LABELS[data.eventType] || data.eventType : "Evento del sistema no seleccionado";
  } else if (triggerType === "SCHEDULE") {
    icon = <Clock className="w-4 h-4 text-emerald-500" />;
    label = `Programado periódicamente (${data.scheduleCron || "cron pendiente"})`;
  } else if (triggerType === "STATE_CHANGE") {
    icon = <Sparkles className="w-4 h-4 text-purple-500" />;
    label = `Cuando ${data.stateChangeEntity || "entidad"} cambia a "${data.stateChangeTo || "estado"}"`;
  } else if (triggerType === "MANUAL") {
    icon = <Zap className="w-4 h-4 text-amber-500" />;
    label = "Activación manual en 1 clic por el docente";
  }

  return (
    <div className="space-y-1.5" data-testid="trigger-node-view">
      <div className="flex items-center gap-2">
        <div className="p-1 rounded-md bg-muted/60">{icon}</div>
        <p className="font-medium text-foreground text-xs">{label}</p>
      </div>
      <p className="text-2xs text-muted-foreground">
        {data.teacherFriendlyLabel || "Este evento inicia la ejecución de la secuencia automática."}
      </p>
    </div>
  );
}
