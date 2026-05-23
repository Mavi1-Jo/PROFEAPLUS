"use client";

import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

interface NewMonthlyPlanButtonProps {
  variant?: "default" | "empty-state";
}

export function NewMonthlyPlanButton({ variant = "default" }: NewMonthlyPlanButtonProps) {
  function handleClick() {
    const el = document.getElementById("monthly-plan-wizard");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        const firstInput = el.querySelector<HTMLInputElement>("#wiz-subject");
        firstInput?.focus();
      }, 300);
    }
  }

  if (variant === "empty-state") {
    return (
      <Button onClick={handleClick} size="lg" className="gap-2">
        <Plus className="w-4 h-4" />
        Crear planificación mensual
      </Button>
    );
  }

  return (
    <Button onClick={handleClick} className="gap-2">
      <Plus className="w-4 h-4" />
      Nueva planificación
    </Button>
  );
}
