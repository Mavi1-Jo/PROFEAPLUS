"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import type {
  MonthlyPlanWeek,
  MonthlyPlanMaterial,
  MonthlyPlanCreditMode,
  MonthlyPlanWeekStatus,
} from "@/app/actions/monthly-planning";
import { MonthlyPlanWeekCard } from "./monthly-plan-week-card";
import { cn } from "@/lib/utils";

interface FilterOption {
  value: string;
  label: string;
  status: MonthlyPlanWeekStatus | null;
}

const FILTER_OPTIONS: FilterOption[] = [
  { value: "all", label: "Todas", status: null },
  { value: "proposed", label: "Propuestas", status: "proposed" },
  { value: "approved", label: "Aprobadas", status: "approved" },
  { value: "generated", label: "Generadas", status: "generated" },
  { value: "in_use", label: "En uso", status: "in_use" },
  { value: "completed", label: "Completadas", status: "completed" },
  { value: "archived", label: "Archivadas", status: "archived" },
];

interface MonthlyPlanCalendarViewProps {
  weeks: MonthlyPlanWeek[];
  materialsByWeekId: Record<string, MonthlyPlanMaterial[]>;
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanCalendarView({
  weeks,
  materialsByWeekId,
  planCreditMode,
}: MonthlyPlanCalendarViewProps) {
  const [activeFilter, setActiveFilter] = useState("all");

  if (weeks.length === 0) {
    return (
      <div className="text-center py-10 space-y-2 border rounded-lg bg-muted/20">
        <CalendarDays className="w-8 h-8 text-muted-foreground/30 mx-auto" />
        <p className="text-sm text-muted-foreground">Esta planificación todavía no tiene semanas generadas.</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          Genera el mapa mensual para comenzar a organizar tus clases.
        </p>
      </div>
    );
  }

  // Only show filter options that have at least 1 week, plus "Todas"
  const statusCounts = weeks.reduce<Record<string, number>>((acc, w) => {
    acc[w.status] = (acc[w.status] ?? 0) + 1;
    return acc;
  }, {});

  const visibleFilters = FILTER_OPTIONS.filter(
    (opt) => opt.status === null || (statusCounts[opt.status] ?? 0) > 0
  );

  const filteredWeeks =
    activeFilter === "all"
      ? weeks
      : weeks.filter((w) => w.status === activeFilter);

  return (
    <div className="space-y-4">
      {/* Filtro por estado — solo si hay más de 1 estado distinto */}
      {visibleFilters.length > 2 && (
        <div className="flex flex-wrap gap-1.5">
          {visibleFilters.map((opt) => {
            const count = opt.status === null ? weeks.length : (statusCounts[opt.status] ?? 0);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setActiveFilter(opt.value)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                  activeFilter === opt.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                {opt.label}
                {opt.status !== null && (
                  <span className="ml-1 tabular-nums opacity-70">({count})</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Grilla de Semanas filtradas (Calendario Docente) */}
      {filteredWeeks.length === 0 ? (
        <div className="text-center py-6 border rounded-lg bg-muted/20">
          <p className="text-sm text-muted-foreground">
            No hay semanas en este estado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {filteredWeeks.map((week) => (
            <MonthlyPlanWeekCard
              key={week.id}
              week={week}
              materials={materialsByWeekId[week.id] ?? []}
              planCreditMode={planCreditMode}
            />
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground bg-muted/40 border border-border rounded-md px-3 py-2">
        Revisa, edita y aprueba cada semana. Las semanas aprobadas estarán listas para generar
        materiales.
      </p>
    </div>
  );
}
