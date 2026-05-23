import { CalendarDays } from "lucide-react";
import type {
  MonthlyPlanWeek,
  MonthlyPlanMaterial,
  MonthlyPlanCreditMode,
} from "@/app/actions/monthly-planning";
import { MonthlyPlanWeekCard } from "./monthly-plan-week-card";

interface MonthlyPlanWeeksMapProps {
  weeks: MonthlyPlanWeek[];
  materialsByWeekId: Record<string, MonthlyPlanMaterial[]>;
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanWeeksMap({
  weeks,
  materialsByWeekId,
  planCreditMode,
}: MonthlyPlanWeeksMapProps) {
  if (weeks.length === 0) {
    return (
      <div className="text-center py-10 space-y-2 border rounded-lg bg-muted/20">
        <CalendarDays className="w-8 h-8 text-muted-foreground/30 mx-auto" />
        <p className="text-sm text-muted-foreground">Aún no hay mapa mensual propuesto.</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          Agrega un documento base y usa el botón de análisis para que Profe A+ sugiera el mapa de
          semanas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {weeks.map((week) => (
        <MonthlyPlanWeekCard
          key={week.id}
          week={week}
          materials={materialsByWeekId[week.id] ?? []}
          planCreditMode={planCreditMode}
        />
      ))}
      <p className="text-xs text-muted-foreground bg-muted/40 border border-border rounded-md px-3 py-2">
        Revisa, edita y aprueba cada semana. Las semanas aprobadas estarán listas para generar
        materiales.
      </p>
    </div>
  );
}
