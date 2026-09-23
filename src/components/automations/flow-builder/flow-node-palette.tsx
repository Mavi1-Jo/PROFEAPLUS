"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Filter,
  PlayCircle,
  Bell,
  MessageSquare,
  CheckSquare,
  FileText,
  AlertTriangle,
  HelpCircle,
} from "lucide-react";
import { FlowBuilderNodeType } from "@/lib/domains/automation/flow-builder-types";
import { ActionType, ConditionFieldRef } from "@/lib/automation/types";

interface FlowNodePaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectOption: (option: {
    type: FlowBuilderNodeType;
    title: string;
    description: string;
    payload: Record<string, unknown>;
  }) => void;
}

interface PaletteActionItem {
  actionType: ActionType;
  title: string;
  description: string;
  category: "COMUNICACION" | "ALERTA" | "TAREA" | "PEDAGOGICO";
  isExecutable: boolean;
}

const AVAILABLE_ACTIONS: PaletteActionItem[] = [
  {
    actionType: "alert.create_teacher_alert",
    title: "Crear alerta en el dashboard",
    description: "Notifica al docente sobre bajas calificaciones, atrasos o inasistencias en el centro de alertas.",
    category: "ALERTA",
    isExecutable: true,
  },
  {
    actionType: "task.create_teacher_task",
    title: "Crear tarea pendiente de seguimiento",
    description: "Crea una tarea en la lista del docente para revisar o coordinar con fecha sugerida.",
    category: "TAREA",
    isExecutable: true,
  },
  {
    actionType: "communication.draft_guardian_message",
    title: "Redactar mensaje personalizado al apoderado",
    description: "Genera un borrador pedagógico con IA para enviar por WhatsApp con revisión previa obligatoria.",
    category: "COMUNICACION",
    isExecutable: true,
  },
  {
    actionType: "communication.draft_course_message",
    title: "Redactar aviso para el curso completo",
    description: "Prepara un comunicado general sobre evaluaciones, materiales o avisos importantes.",
    category: "COMUNICACION",
    isExecutable: true,
  },
  {
    actionType: "communication.send_reminder",
    title: "Preparar recordatorio por canal seguro",
    description: "Alista un recordatorio de prueba o reunión verificando consentimiento y horario de silencio.",
    category: "COMUNICACION",
    isExecutable: true,
  },
  {
    actionType: "test_prep.generate_preparation_material",
    title: "Generar guía y temario de estudio",
    description: "Genera un borrador de temario y ejercicios preparatorios basado en los OAs.",
    category: "PEDAGOGICO",
    isExecutable: false,
  },
  {
    actionType: "assessment.generate_feedback",
    title: "Generar retroalimentación cualitativa",
    description: "Crea sugerencias pedagógicas personalizadas para estudiantes con rezago.",
    category: "PEDAGOGICO",
    isExecutable: false,
  },
];

interface PaletteConditionItem {
  fieldRef: ConditionFieldRef;
  title: string;
  description: string;
  defaultOperator: "less_than" | "greater_than_or_equal" | "equals";
  defaultValue: string | number;
}

const AVAILABLE_CONDITIONS: PaletteConditionItem[] = [
  {
    fieldRef: "event.score_percentage",
    title: "Porcentaje de logro menor a un umbral",
    description: "Se activa si la calificación es menor al porcentaje especificado (ej. < 60%).",
    defaultOperator: "less_than",
    defaultValue: 60,
  },
  {
    fieldRef: "event.score",
    title: "Nota de evaluación reprobatoria",
    description: "Filtra si la nota obtenida es menor a la nota de aprobación (ej. < 4.0 en Chile).",
    defaultOperator: "less_than",
    defaultValue: 4.0,
  },
  {
    fieldRef: "signal.consecutive_low_scores",
    title: "Evaluaciones consecutivas reprobadas",
    description: "Detecta cuando un alumno acumula 2 o más evaluaciones deficientes seguidas.",
    defaultOperator: "greater_than_or_equal",
    defaultValue: 2,
  },
  {
    fieldRef: "planning.missing_evaluations_count",
    title: "Planificación con evaluaciones pendientes",
    description: "Comprueba si un mes tiene evaluaciones pendientes de agendar.",
    defaultOperator: "greater_than_or_equal",
    defaultValue: 1,
  },
];

export function FlowNodePalette({
  open,
  onOpenChange,
  onSelectOption,
}: FlowNodePaletteProps) {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"action" | "condition">("action");

  const filteredActions = AVAILABLE_ACTIONS.filter(
    (a) =>
      a.title.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase())
  );

  const filteredConditions = AVAILABLE_CONDITIONS.filter(
    (c) =>
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase())
  );

  const handlePickAction = (action: PaletteActionItem) => {
    const defaultInputs: Record<string, Record<string, unknown>> = {
      "task.create_teacher_task": { task_text: "Revisar seguimiento y acompañamiento pedagógico" },
      "alert.create_teacher_alert": {
        title: "Alerta pedagógica",
        message: "Alerta generada automáticamente por regla docente.",
        severity: "INFO",
      },
      "communication.draft_guardian_message": {
        student_id: "student_default",
        topic: "Acompañamiento pedagógico",
      },
      "reinforcement.draft_exercises": {
        student_id: "student_default",
        objective_id: "obj_default",
      },
      "test_prep.generate_formative_quiz": {
        course_id: "course_default",
        topic: "Evaluación formativa de refuerzo",
      },
    };

    onSelectOption({
      type: "action",
      title: action.title,
      description: action.description,
      payload: {
        actionType: action.actionType,
        actionVersion: "1.0.0",
        approvalPreference: "ALWAYS_HUMAN_APPROVAL",
        inputMapping: defaultInputs[action.actionType] || {},
      },
    });
    onOpenChange(false);
  };

  const handlePickCondition = (condition: PaletteConditionItem) => {
    onSelectOption({
      type: "condition",
      title: condition.title,
      description: condition.description,
      payload: {
        fieldRef: condition.fieldRef,
        operator: condition.defaultOperator,
        value: condition.defaultValue,
      },
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 gap-0 overflow-hidden" data-testid="flow-node-palette">
        <DialogHeader className="p-5 pb-3 border-b">
          <DialogTitle className="text-base font-bold text-foreground">
            Añadir paso a la automatización
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Selecciona una acción docente o una regla de condición para continuar el flujo.
          </DialogDescription>

          <div className="flex items-center gap-2 pt-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Buscar por palabra clave..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 text-xs h-9"
                data-testid="palette-search-input"
              />
            </div>
            <div className="flex rounded-lg border p-0.5 bg-muted/40">
              <Button
                type="button"
                variant={activeTab === "action" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs px-3"
                data-testid="palette-tab-action"
                onClick={() => setActiveTab("action")}
              >
                <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
                Acciones ({filteredActions.length})
              </Button>
              <Button
                type="button"
                variant={activeTab === "condition" ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs px-3"
                data-testid="palette-tab-condition"
                onClick={() => setActiveTab("condition")}
              >
                <Filter className="w-3.5 h-3.5 mr-1.5" />
                Condiciones ({filteredConditions.length})
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 max-h-[380px] overflow-y-auto space-y-2.5">
          {activeTab === "action" ? (
            filteredActions.length === 0 ? (
              <p className="text-center py-8 text-xs text-muted-foreground">
                No se encontraron acciones con ese término.
              </p>
            ) : (
              filteredActions.map((item) => (
                <div
                  key={item.actionType}
                  role="button"
                  tabIndex={0}
                  data-testid={`palette-action-${item.actionType}`}
                  onClick={() => handlePickAction(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handlePickAction(item);
                    }
                  }}
                  className="flex items-start justify-between gap-3 p-3 rounded-lg border bg-card hover:border-primary/60 hover:bg-primary/5 transition-colors cursor-pointer text-left group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-foreground group-hover:text-primary">
                        {item.title}
                      </span>
                      {item.isExecutable ? (
                        <Badge variant="outline" className="text-2xs bg-emerald-50 text-emerald-700 border-emerald-200">
                          Lista para activar
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-2xs text-muted-foreground">
                          Borrador / Contrato
                        </Badge>
                      )}
                    </div>
                    <p className="text-2xs text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" className="shrink-0 text-xs h-7">
                    Elegir
                  </Button>
                </div>
              ))
            )
          ) : filteredConditions.length === 0 ? (
            <p className="text-center py-8 text-xs text-muted-foreground">
              No se encontraron condiciones con ese término.
            </p>
          ) : (
            filteredConditions.map((item) => (
              <div
                key={item.fieldRef}
                role="button"
                tabIndex={0}
                data-testid={`palette-condition-${item.fieldRef}`}
                onClick={() => handlePickCondition(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handlePickCondition(item);
                  }
                }}
                className="flex items-start justify-between gap-3 p-3 rounded-lg border bg-card hover:border-amber-500/60 hover:bg-amber-500/5 transition-colors cursor-pointer text-left group"
              >
                <div className="space-y-1">
                  <span className="font-semibold text-xs text-foreground group-hover:text-amber-600">
                    {item.title}
                  </span>
                  <p className="text-2xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <Button variant="ghost" size="sm" className="shrink-0 text-xs h-7">
                  Elegir
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
