"use client";

import React from "react";
import { Save, Play, Pause, X, Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FlowValidationResult } from "@/lib/domains/automation/flow-builder-types";
import { FlowValidationPanel } from "./flow-validation-panel";

interface FlowBuilderToolbarProps {
  name: string;
  description: string;
  status: "DRAFT" | "ENABLED" | "PAUSED" | "DISABLED" | "ARCHIVED";
  validation: FlowValidationResult;
  isSaving: boolean;
  onNameChange: (name: string) => void;
  onDescriptionChange: (desc: string) => void;
  onSaveDraft: () => void;
  onToggleActive: () => void;
  onClose: () => void;
}

export function FlowBuilderToolbar({
  name,
  description,
  status,
  validation,
  isSaving,
  onNameChange,
  onDescriptionChange,
  onSaveDraft,
  onToggleActive,
  onClose,
}: FlowBuilderToolbarProps) {
  const isEnabled = status === "ENABLED";
  const canEnable = validation.canEnable;

  return (
    <header
      className="p-3 sm:p-4 border-b bg-card flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 select-none"
      data-testid="flow-builder-toolbar"
    >
      {/* Left: Icon & Title/Description Inputs + Mobile/Tablet Close */}
      <div className="flex items-center justify-between gap-2.5 sm:gap-3 w-full lg:w-auto lg:flex-1 min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="flex-1 min-w-0 space-y-0.5 sm:space-y-1">
            <Input
              data-testid="flow-name-input"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Nombre del flujo (ej. Avisar inasistencias reiteradas)..."
              className="text-sm font-bold h-8 px-2 bg-transparent border-none hover:bg-muted/40 focus:bg-background focus:border focus:ring-1 text-foreground w-full"
            />
            <Input
              data-testid="flow-description-input"
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Descripción pedagógica para recordar el propósito del flujo..."
              className="text-xs h-6 px-2 bg-transparent border-none hover:bg-muted/40 focus:bg-background focus:border text-muted-foreground w-full truncate"
            />
          </div>
        </div>

        {/* Mobile / Tablet close button */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="w-8 h-8 sm:w-9 sm:h-9 text-muted-foreground hover:text-foreground shrink-0 lg:hidden"
          onClick={onClose}
          title="Cerrar editor"
          aria-label="Cerrar editor"
          data-testid="btn-close-builder"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Right: Diagnostics & Action Buttons */}
      <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end w-full lg:w-auto">
        <FlowValidationPanel validation={validation} compact={true} />

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs h-8 sm:h-9 gap-1.5"
            data-testid="btn-save-draft"
            disabled={isSaving}
            onClick={onSaveDraft}
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Guardar Borrador
          </Button>

          <Button
            type="button"
            variant={isEnabled ? "secondary" : "default"}
            size="sm"
            className="text-xs h-8 sm:h-9 gap-1.5"
            data-testid="btn-toggle-active"
            disabled={isSaving || (!isEnabled && !canEnable)}
            onClick={onToggleActive}
            title={
              !isEnabled && !canEnable
                ? "Resuelve los pasos pendientes antes de activar este flujo."
                : isEnabled
                ? "Pausar este flujo"
                : "Activar este flujo"
            }
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isEnabled ? (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-600" />
                Pausar Flujo
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Activar Flujo
              </>
            )}
          </Button>

          {/* Desktop close button */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden lg:flex w-9 h-9 text-muted-foreground hover:text-foreground shrink-0"
            onClick={onClose}
            title="Cerrar editor"
            aria-label="Cerrar editor"
            data-testid="btn-close-builder"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
