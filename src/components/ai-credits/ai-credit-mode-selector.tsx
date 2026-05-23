"use client";

import { cn } from "@/lib/utils";

// ── Types ────────────────────────────────────────────────────────────────────

export type CreditMode = "ahorro" | "standard" | "completo";

interface ModeDef {
  id: CreditMode;
  label: string;
  hint: string;
}

const MODES: ModeDef[] = [
  { id: "ahorro",    label: "Ahorro",    hint: "Respuesta más breve" },
  { id: "standard",  label: "Estándar",  hint: "Equilibrio calidad/costo" },
  { id: "completo",  label: "Completo",  hint: "Respuesta más detallada" },
];

interface AiCreditModeSelectorProps {
  selectedMode: CreditMode;
  onModeChange: (mode: CreditMode) => void;
  hasAhorroMode: boolean;
  hasCompletoMode: boolean;
  className?: string;
}

// ── Component ────────────────────────────────────────────────────────────────

export function AiCreditModeSelector({
  selectedMode,
  onModeChange,
  hasAhorroMode,
  hasCompletoMode,
  className,
}: AiCreditModeSelectorProps) {
  const available = MODES.filter((m) => {
    if (m.id === "ahorro") return hasAhorroMode;
    if (m.id === "completo") return hasCompletoMode;
    return true; // standard is always available
  });

  // If only standard is available, nothing to select — hide the selector.
  if (available.length <= 1) return null;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
        Modo de generación
      </span>
      <div className="flex gap-1.5 flex-wrap">
        {available.map((mode) => {
          const isSelected = selectedMode === mode.id;
          const isRecommended = mode.id === "standard";
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onModeChange(mode.id)}
              title={mode.hint}
              className={cn(
                "relative flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-input bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
              )}
            >
              {mode.label}
              {isRecommended && !isSelected && (
                <span className="ml-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary leading-none">
                  rec.
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
