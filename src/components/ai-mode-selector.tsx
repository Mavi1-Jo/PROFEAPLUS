"use client";

import { cn } from "@/lib/utils";
import { AI_MODES_UI, type LegacyAiMode } from "@/lib/ai-modes";

export type AiMode = LegacyAiMode;

export interface AiModeSelectorProps {
  selectedMode: AiMode;
  onModeChange: (mode: AiMode) => void;
  availableModes?: readonly AiMode[] | AiMode[];
  className?: string;
  label?: string;
  showLabel?: boolean;
}

export function AiModeSelector({
  selectedMode,
  onModeChange,
  availableModes,
  className,
  label = "Modo de generación",
  showLabel = true,
}: AiModeSelectorProps) {
  const modesToRender = availableModes
    ? AI_MODES_UI.filter((m) => availableModes.includes(m.value as AiMode))
    : AI_MODES_UI;

  if (modesToRender.length <= 1) return null;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {showLabel && (
        <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
          {label}
        </span>
      )}
      <div className="flex gap-1.5 flex-wrap">
        {modesToRender.map((mode) => {
          const modeVal = mode.value as AiMode;
          const isSelected = selectedMode === modeVal;
          const isRecommended = modeVal === "standard";
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onModeChange(modeVal)}
              title={mode.description}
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
