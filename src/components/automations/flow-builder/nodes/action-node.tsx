"use client";

import React from "react";
import { PlayCircle, ShieldCheck, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FlowBuilderNode, FlowBuilderActionData } from "@/lib/domains/automation/flow-builder-types";
import { EXECUTABLE_ACTION_TYPES } from "@/lib/domains/automation/flow-builder-validator";

interface ActionNodeProps {
  node: FlowBuilderNode;
}

const ACTION_LABELS: Record<string, { label: string; tip: string }> = {
  "alert.create_teacher_alert": {
    label: "Crear alerta en el dashboard del docente",
    tip: "Aparecerá en el centro de alertas con desglose de causas.",
  },
  "communication.draft_course_message": {
    label: "Redactar borrador de aviso para el curso completo",
    tip: "Genera texto listo para revisar y enviar sin despacho automático.",
  },
  "communication.draft_guardian_message": {
    label: "Redactar mensaje personalizado al apoderado",
    tip: "Incluye datos pedagógicos relevantes con revisión humana obligatoria.",
  },
  "communication.draft_family_notification": {
    label: "Redactar citación o comunicación a la familia",
    tip: "Borrador respetando horarios de descanso docente.",
  },
  "communication.send_reminder": {
    label: "Preparar recordatorio por canal autorizado",
    tip: "Verifica consentimiento del apoderado antes de abrir WhatsApp.",
  },
  "task.create_teacher_task": {
    label: "Crear tarea en la lista de pendientes del profesor",
    tip: "Agrega seguimiento con fecha sugerida en tu agenda.",
  },
  "test_prep.generate_preparation_material": {
    label: "Generar temario de estudio y guía preparatoria",
    tip: "Borrador de material basado en los OAs de la unidad.",
  },
  "assessment.generate_feedback": {
    label: "Generar sugerencias de retroalimentación pedagógica",
    tip: "Retroalimentación formativa cualitativa para el estudiante.",
  },
  "report.generate_unit_report": {
    label: "Generar informe pedagógico de cierre de unidad",
    tip: "Compilación de notas y cobertura de objetivos.",
  },
};

export function ActionNodeView({ node }: ActionNodeProps) {
  const data = node.data as { kind: "action" } & FlowBuilderActionData;
  const actionType = data.actionType;
  const actionInfo = ACTION_LABELS[actionType] || {
    label: "Paso configurado por Profe A+",
    tip: "Acción automatizada sobre el contexto escolar.",
  };

  const isExecutable = EXECUTABLE_ACTION_TYPES.has(actionType);
  const requiresApproval = data.approvalPreference !== "AUTO_ALLOWED";

  return (
    <div className="space-y-2" data-testid="action-node-view">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-md bg-primary/10 text-primary">
            <PlayCircle className="w-4 h-4" />
          </div>
          <div>
            <p className="font-medium text-foreground text-xs">{actionInfo.label}</p>
            <p className="text-2xs text-muted-foreground">{actionInfo.tip}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap pt-1">
        {requiresApproval ? (
          <Badge
            variant="secondary"
            className="text-2xs gap-1 bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300"
          >
            <ShieldCheck className="w-3 h-3 text-blue-600" />
            Revisión docente requerida
          </Badge>
        ) : (
          <Badge variant="outline" className="text-2xs">
            Ejecución automática
          </Badge>
        )}

        <Badge
          variant="outline"
          className="text-2xs gap-1 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
          title="Nada se ejecuta ni se envía sin tu revisión y aprobación previa."
        >
          <Lock className="w-2.5 h-2.5" />
          Protección docente activa
        </Badge>

        {!isExecutable && (
          <Badge variant="outline" className="text-2xs text-muted-foreground bg-muted border-border">
            Próximamente
          </Badge>
        )}
      </div>
    </div>
  );
}
