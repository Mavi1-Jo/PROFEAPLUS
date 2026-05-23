"use client";

import { cn } from "@/lib/utils";

interface AiCreditConfirmationPreferenceProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export function AiCreditConfirmationPreference({
  checked,
  onChange,
  className,
}: AiCreditConfirmationPreferenceProps) {
  return (
    <div className={cn("flex items-start justify-between gap-3 py-1", className)}>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-xs font-medium text-foreground leading-tight">
          Confirmar antes de generar
        </span>
        <span className="text-[10px] text-muted-foreground leading-tight">
          {checked
            ? "Aparecerá un aviso con el costo antes de cada generación."
            : "Profe A+ generará directo usando los créditos estimados que ves arriba."}
        </span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          checked ? "bg-primary" : "bg-input"
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform duration-200",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </button>
    </div>
  );
}
