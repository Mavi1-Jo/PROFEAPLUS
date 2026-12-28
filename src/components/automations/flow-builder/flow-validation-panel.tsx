"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FlowValidationResult } from "@/lib/domains/automation/flow-builder-types";

interface FlowValidationPanelProps {
  validation: FlowValidationResult;
  compact?: boolean;
}

function getActionableErrorMessage(errors: Array<{ code: string; message: string }>): string {
  if (errors.length === 0) return "";
  if (errors.length === 1) {
    const err = errors[0];
    switch (err.code) {
      case "ACTION_REQUIRED":
      case "ACTION_TYPE_REQUIRED":
        return "Falta definir qué debe hacer Profe A+";
      case "TRIGGER_REQUIRED":
      case "TRIGGER_EVENT_REQUIRED":
        return "Falta definir cuándo iniciar este flujo";
      case "NAME_REQUIRED":
        return "Falta asignar un nombre al flujo";
      case "TRIGGER_SCHEDULE_REQUIRED":
        return "Falta definir la frecuencia programada";
      case "TRIGGER_STATE_CHANGE_INCOMPLETE":
        return "Falta completar la condición del cambio";
      case "MULTIPLE_TRIGGERS_PROHIBITED":
        return "Solo se permite un punto de inicio";
      case "CIRCULAR_REFERENCE":
        return "Hay un ciclo en los pasos del flujo";
      case "ORPHAN_NODE":
        return "Hay pasos desconectados en el flujo";
      default:
        return err.message || "Falta completar un paso del flujo";
    }
  }
  return `${errors.length} pasos pendientes por resolver`;
}

export function FlowValidationPanel({ validation, compact = false }: FlowValidationPanelProps) {
  const { valid, canEnable, issues } = validation;
  const errors = issues.filter((i) => i.severity === "ERROR");
  const warnings = issues.filter((i) => i.severity === "WARNING");

  if (compact) {
    if (canEnable) {
      return (
        <Badge
          variant="outline"
          data-testid="validation-badge"
          data-badge-state="ready"
          className="text-2xs gap-1.5 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          Listo para activar
        </Badge>
      );
    }
    if (valid) {
      return (
        <Badge
          variant="outline"
          data-testid="validation-badge"
          data-badge-state="draft-only"
          className="text-2xs gap-1.5 bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          {warnings.some((w) => w.code === "TRIGGER_NOT_CONNECTED_WARNING")
            ? "Válido solo como borrador: aún no se ejecuta sola"
            : "Válido solo como borrador"}
        </Badge>
      );
    }
    return (
      <Badge
        variant="destructive"
        data-testid="validation-badge"
        data-badge-state="error"
        className="text-2xs gap-1.5"
      >
        <AlertCircle className="w-3.5 h-3.5" />
        {getActionableErrorMessage(errors)}
      </Badge>
    );
  }

  return (
    <div
      className="p-3 rounded-lg border bg-card text-xs space-y-2"
      data-testid="flow-validation-panel"
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground flex items-center gap-1.5">
          Estado del flujo
        </span>
        {canEnable ? (
          <Badge className="bg-emerald-600 text-white text-2xs">Listo</Badge>
        ) : valid ? (
          <Badge variant="secondary" className="text-2xs">Borrador</Badge>
        ) : (
          <Badge variant="destructive" className="text-2xs">Incompleto</Badge>
        )}
      </div>

      {errors.length > 0 && (
        <div className="space-y-1.5">
          {errors.map((err, idx) => (
            <div
              key={idx}
              data-testid={`validation-error-${err.code}`}
              className="flex items-start gap-2 text-destructive bg-destructive/10 p-2 rounded-md text-2xs"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{err.message}</p>
                {err.pedagogicalTip && (
                  <p className="text-muted-foreground mt-0.5">{err.pedagogicalTip}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="space-y-1.5">
          {warnings.map((warn, idx) => (
            <div
              key={idx}
              data-testid={`validation-warning-${warn.code}`}
              className="flex items-start gap-2 text-amber-800 dark:text-amber-300 bg-amber-500/10 p-2 rounded-md text-2xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-semibold">{warn.message}</p>
                {warn.pedagogicalTip && (
                  <p className="text-muted-foreground mt-0.5">{warn.pedagogicalTip}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
