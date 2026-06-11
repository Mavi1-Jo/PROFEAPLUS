"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { CalendarDays, Clock, Users, ChevronRight, ArrowUp, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { MonthlyPlan, MonthlyPlanStatus } from "@/app/actions/monthly-planning";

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

function normalizeString(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .trim();
}

function getPlanSearchText(plan: MonthlyPlan): string {
  const course = plan.courses as { id: string; name: string } | null | undefined;
  
  const fields = [
    plan.subject,
    plan.level,
    course?.name,
    plan.general_objective,
    plan.month_year,
    formatMonthYear(plan.month_year),
    STATUS_LABELS[plan.status as MonthlyPlanStatus] || plan.status,
    new Date(plan.created_at).toLocaleDateString("es-CL"),
  ];

  return normalizeString(fields.filter(Boolean).join(" "));
}

interface MonthlyPlanListProps {
  plans: MonthlyPlan[];
}

export function MonthlyPlanList({ plans }: MonthlyPlanListProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredPlans = useMemo(() => {
    const query = normalizeString(searchQuery);
    if (!query) return plans;

    return plans.filter((plan) => {
      const searchText = getPlanSearchText(plan);
      return searchText.includes(query);
    });
  }, [plans, searchQuery]);

  if (plans.length === 0) {
    return (
      <div className="text-center py-10 space-y-2 border rounded-lg bg-muted/20">
        <CalendarDays className="w-8 h-8 text-muted-foreground/30 mx-auto" />
        <p className="text-sm text-muted-foreground">
          Usa el asistente de arriba para crear tu primera planificación.
        </p>
        <a
          href="#monthly-plan-wizard"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          Ir al asistente
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Busca por curso, asignatura, mes, año o estado..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 bg-background"
          aria-label="Buscar planificación"
        />
      </div>

      {searchQuery && (
        <p className="text-xs text-muted-foreground px-1">
          Mostrando {filteredPlans.length} de {plans.length} planificaci{plans.length === 1 ? "ón" : "ones"}
        </p>
      )}

      {/* Lista de planificaciones */}
      {filteredPlans.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-muted/10">
          <p className="text-sm text-foreground font-medium">No encontramos planificaciones con esa búsqueda.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Prueba con otro curso, asignatura, mes o estado.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPlans.map((plan) => {
            const course = plan.courses as { id: string; name: string } | null | undefined;
            const status = plan.status as MonthlyPlanStatus;

            return (
              <div
                key={plan.id}
                className="border rounded-lg p-4 bg-card space-y-3 hover:border-primary/30 transition-colors"
              >
                {/* Header */}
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

                {/* Objetivo — max 2 líneas */}
                {plan.general_objective && (
                  <p className="text-xs text-muted-foreground line-clamp-2 border-l-2 border-muted pl-2">
                    {plan.general_objective}
                  </p>
                )}

                {/* Chips */}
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
                      {plan.hours_per_week} clases/sem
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

                {/* Footer */}
                <div className="flex items-center justify-between pt-0.5">
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(plan.created_at).toLocaleDateString("es-CL")}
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
      )}
    </div>
  );
}
