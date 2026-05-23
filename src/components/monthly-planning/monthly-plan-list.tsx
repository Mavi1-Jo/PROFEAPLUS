import Link from "next/link";
import { CalendarDays, Clock, Users, ChevronRight } from "lucide-react";
import type { MonthlyPlan, MonthlyPlanStatus } from "@/app/actions/monthly-planning";
import { NewMonthlyPlanButton } from "./new-monthly-plan-button";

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
  ahorro: "Ahorro",
  standard: "Estándar",
  completo: "Completo",
};

function formatMonthYear(monthYear: string): string {
  // monthYear is "YYYY-MM"
  const [year, month] = monthYear.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1, 1);
  return date.toLocaleDateString("es-CL", { month: "long", year: "numeric" });
}

interface MonthlyPlanListProps {
  plans: MonthlyPlan[];
  courses: { id: string; name: string }[];
}

export function MonthlyPlanList({ plans, courses }: MonthlyPlanListProps) {
  if (plans.length === 0) {
    return (
      <div className="text-center py-14 space-y-4">
        <CalendarDays className="w-12 h-12 text-muted-foreground/30 mx-auto" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">
            Aún no tienes planificaciones mensuales
          </p>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            Crea tu primera planificación para organizar 4 o 5 semanas de clases antes de generar
            materiales con IA.
          </p>
        </div>
        <NewMonthlyPlanButton courses={courses} variant="empty-state" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {plans.map((plan) => {
        const course = plan.courses as { id: string; name: string } | null | undefined;
        const status = plan.status as MonthlyPlanStatus;

        return (
          <div
            key={plan.id}
            className="border rounded-lg p-4 bg-card space-y-3"
          >
            {/* Header: asignatura + estado */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug">{plan.subject}</p>
                {plan.level && (
                  <p className="text-xs text-muted-foreground mt-0.5">{plan.level}</p>
                )}
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"}`}
              >
                {STATUS_LABELS[status] ?? status}
              </span>
            </div>

            {/* Objetivo general (si existe) */}
            {plan.general_objective && (
              <p className="text-xs text-muted-foreground line-clamp-2 border-l-2 border-muted pl-2">
                {plan.general_objective}
              </p>
            )}

            {/* Meta chips */}
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-medium flex items-center gap-1">
                <CalendarDays className="w-3 h-3" />
                {formatMonthYear(plan.month_year)}
              </span>
              <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">
                {plan.weeks_count} semanas
              </span>
              {plan.hours_per_week && (
                <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {plan.hours_per_week} h/sem
                </span>
              )}
              {plan.inclusive_focus && (
                <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  Inclusivo
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">
                IA {CREDIT_MODE_LABELS[plan.credit_mode] ?? plan.credit_mode}
              </span>
              {course && (
                <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">
                  {course.name}
                </span>
              )}
            </div>

            {/* Footer: fecha + link */}
            <div className="flex items-center justify-between pt-0.5">
              <p className="text-[11px] text-muted-foreground">
                Creado el {new Date(plan.created_at).toLocaleDateString("es-CL")}
              </p>
              <Link
                href={`/app/planificacion-mensual/${plan.id}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Abrir planificación
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
