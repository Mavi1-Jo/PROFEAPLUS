import { CalendarDays, Clock, Users, FileQuestion } from "lucide-react";
import type { MonthlyPlan, MonthlyPlanStatus } from "@/app/actions/monthly-planning";
import Link from "next/link";
import { MonthlyPlanDeleteButton } from "@/components/monthly-planning/monthly-plan-delete-button";
import { Button } from "@/components/ui/button";

const STATUS_LABELS: Record<MonthlyPlanStatus, string> = {
  draft: "Borrador",
  map_proposed: "Mapa propuesto",
  in_progress: "En progreso",
  completed: "Completado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<MonthlyPlanStatus, string> = {
  draft: "bg-gray-100 text-gray-600",
  map_proposed: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-400",
};

const CREDIT_MODE_LABELS: Record<string, string> = {
  ahorro: "Rápido",
  standard: "Recomendado",
  completo: "Avanzado",
};

function formatMonthYear(monthYear: string): string {
  const [year, month] = monthYear.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1, 1);
  return date.toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

interface MonthlyPlanDetailHeaderProps {
  plan: MonthlyPlan;
}

export function MonthlyPlanDetailHeader({ plan }: MonthlyPlanDetailHeaderProps) {
  const status = plan.status as MonthlyPlanStatus;
  const course = plan.courses as { id: string; name: string } | null | undefined;

  return (
    <div className="space-y-3">
      {/* Título + estado */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight leading-tight">{plan.subject}</h1>
          {plan.level && (
            <p className="text-muted-foreground mt-0.5">{plan.level}</p>
          )}
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          <Link href={`/app/preparacion-pruebas?from=monthly-plan&planId=${plan.id}`}>
            <Button size="sm" variant="outline" className="h-8 gap-1 text-primary hover:text-primary/80">
              <FileQuestion className="w-4 h-4" />
              Preparar prueba general
            </Button>
          </Link>
          <span
            className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"}`}
          >
            {STATUS_LABELS[status] ?? status}
          </span>
          <MonthlyPlanDeleteButton planId={plan.id} />
        </div>
      </div>

      {/* Chips de metadatos */}
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="px-2.5 py-1 rounded-md bg-primary/10 text-primary font-medium flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5" />
          {formatMonthYear(plan.month_year)}
        </span>
        <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground">
          {plan.weeks_count} semanas
        </span>
        {plan.hours_per_week && (
          <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {plan.hours_per_week} h/semana
          </span>
        )}
        {plan.inclusive_focus && (
          <span className="px-2.5 py-1 rounded-md bg-purple-100 text-purple-700 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Enfoque inclusivo
          </span>
        )}
        <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground">
          IA {CREDIT_MODE_LABELS[plan.credit_mode] ?? plan.credit_mode}
        </span>
        {course && (
          <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground">
            {course.name}
          </span>
        )}
      </div>

      {/* Objetivo general */}
      {plan.general_objective && (
        <div className="border-l-2 border-primary/30 pl-3">
          <p className="text-xs text-muted-foreground font-medium mb-0.5">Objetivo del mes</p>
          <p className="text-sm text-foreground">{plan.general_objective}</p>
        </div>
      )}
    </div>
  );
}
