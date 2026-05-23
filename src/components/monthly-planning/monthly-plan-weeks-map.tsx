import { CalendarDays, BookOpen, Layers, Play } from "lucide-react";
import type { MonthlyPlanWeek, MonthlyPlanWeekStatus } from "@/app/actions/monthly-planning";

const WEEK_STATUS_LABELS: Record<MonthlyPlanWeekStatus, string> = {
  proposed: "Propuesta",
  approved: "Aprobada",
  generating: "Generando",
  generated: "Generada",
  in_use: "En uso",
  completed: "Completada",
  archived: "Archivada",
};

const WEEK_STATUS_COLORS: Record<MonthlyPlanWeekStatus, string> = {
  proposed: "bg-blue-100 text-blue-700",
  approved: "bg-green-100 text-green-700",
  generating: "bg-amber-100 text-amber-700",
  generated: "bg-indigo-100 text-indigo-700",
  in_use: "bg-purple-100 text-purple-700",
  completed: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-400",
};

interface MonthlyPlanWeeksMapProps {
  weeks: MonthlyPlanWeek[];
}

export function MonthlyPlanWeeksMap({ weeks }: MonthlyPlanWeeksMapProps) {
  if (weeks.length === 0) {
    return (
      <div className="text-center py-10 space-y-2 border rounded-lg bg-muted/20">
        <CalendarDays className="w-8 h-8 text-muted-foreground/30 mx-auto" />
        <p className="text-sm text-muted-foreground">Aún no hay mapa mensual propuesto.</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          Agrega un documento base y usa el botón de análisis para que Profe A+ sugiera el mapa de semanas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {weeks.map((week) => {
        const status = week.status as MonthlyPlanWeekStatus;

        return (
          <div key={week.id} className="border rounded-lg p-4 bg-card space-y-3">
            {/* Header: número + etiqueta + estado */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                    Semana {week.week_number}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      WEEK_STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {WEEK_STATUS_LABELS[status] ?? status}
                  </span>
                </div>
                {week.week_label && (
                  <p className="text-sm font-semibold mt-0.5 leading-snug">{week.week_label}</p>
                )}
              </div>
            </div>

            {/* Campos propuestos */}
            <div className="space-y-2.5">
              {week.proposed_objectives && (
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                    <BookOpen className="w-3 h-3" />
                    Objetivos propuestos
                  </p>
                  <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                    {week.proposed_objectives}
                  </p>
                </div>
              )}
              {week.proposed_content && (
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                    <Layers className="w-3 h-3" />
                    Contenidos propuestos
                  </p>
                  <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                    {week.proposed_content}
                  </p>
                </div>
              )}
              {week.proposed_activities && (
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                    <Play className="w-3 h-3" />
                    Actividades propuestas
                  </p>
                  <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                    {week.proposed_activities}
                  </p>
                </div>
              )}
            </div>
          </div>
        );
      })}

      <p className="text-xs text-muted-foreground bg-muted/40 border border-border rounded-md px-3 py-2">
        Revisa estas semanas antes de generar materiales. Podrás aprobar y ajustar cada semana en la siguiente etapa.
      </p>
    </div>
  );
}
