"use client";

import React from "react";
import { Filter, HelpCircle } from "lucide-react";
import { FlowBuilderNode, FlowBuilderConditionData } from "@/lib/domains/automation/flow-builder-types";

interface ConditionNodeProps {
  node: FlowBuilderNode;
}

const OPERATOR_LABELS: Record<string, string> = {
  equals: "es igual a",
  not_equals: "no es igual a",
  greater_than: "es mayor que",
  less_than: "es menor que",
  greater_than_or_equal: "es mayor o igual a",
  less_than_or_equal: "es menor o igual a",
  contains: "contiene",
  in: "está en",
  not_in: "no está en",
};

const FIELD_LABELS: Record<string, string> = {
  "event.score_percentage": "Porcentaje de logro de la evaluación",
  "event.score": "Calificación obtenida",
  "signal.consecutive_low_scores": "Evaluaciones consecutivas reprobadas",
  "signal.objective_failure_rate": "Tasa de reprobación del objetivo",
  "planning.missing_evaluations_count": "Evaluaciones pendientes de planificar",
  "student.grade_level": "Nivel o curso del estudiante",
  "course.subject_name": "Nombre de la asignatura",
  "guardian.contact_status": "Estado de contacto del apoderado",
};

export function ConditionNodeView({ node }: ConditionNodeProps) {
  const data = node.data as { kind: "condition" } & FlowBuilderConditionData;
  const fieldName = FIELD_LABELS[data.fieldRef] || data.fieldRef || "Campo no seleccionado";
  const opName = OPERATOR_LABELS[data.operator] || data.operator || "operador";
  const val = data.value !== undefined ? String(data.value) : "—";

  return (
    <div className="space-y-1.5" data-testid="condition-node-view">
      <div className="flex items-center gap-2">
        <div className="p-1 rounded-md bg-amber-500/10 text-amber-600">
          <Filter className="w-4 h-4" />
        </div>
        <p className="font-medium text-foreground text-xs">
          Si: <span className="text-primary font-semibold">{fieldName}</span> {opName}{" "}
          <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-foreground font-semibold">
            {val}
          </span>
        </p>
      </div>
      <p className="text-2xs text-muted-foreground flex items-center gap-1">
        <HelpCircle className="w-3 h-3" />
        Solo continúa la secuencia si el estudiante o evento cumple esta regla pedagógica.
      </p>
    </div>
  );
}
