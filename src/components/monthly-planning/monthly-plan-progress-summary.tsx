import type { MonthlyPlanWeek, MonthlyPlanMaterial } from "@/app/actions/monthly-planning";

interface MonthlyPlanProgressSummaryProps {
  weeks: MonthlyPlanWeek[];
  materials: MonthlyPlanMaterial[];
}

export function MonthlyPlanProgressSummary({
  weeks,
  materials,
}: MonthlyPlanProgressSummaryProps) {
  const activeWeeks = weeks.filter((w) => w.status !== "archived");
  const totalWeeks = activeWeeks.length;

  if (totalWeeks === 0) return null;

  const proposedCount = activeWeeks.filter((w) => w.status === "proposed").length;
  const approvedCount = activeWeeks.filter((w) => w.status === "approved").length;
  const generatedCount = activeWeeks.filter((w) => w.status === "generated").length;
  const inUseCount = activeWeeks.filter((w) => w.status === "in_use").length;
  const completedCount = activeWeeks.filter((w) => w.status === "completed").length;

  const activeMaterials = materials.filter((m) => m.status !== "archived");
  const approvedMaterialsCount = activeMaterials.filter((m) => m.status === "approved").length;

  const completionPercent = totalWeeks > 0 ? Math.round((completedCount / totalWeeks) * 100) : 0;
  const progressPercent =
    totalWeeks > 0
      ? Math.round(((completedCount + inUseCount) / totalWeeks) * 100)
      : 0;

  const summaryText =
    completedCount === totalWeeks
      ? "¡Mes completado! Todas las semanas están finalizadas."
      : inUseCount > 0
      ? `${inUseCount} semana${inUseCount > 1 ? "s" : ""} en uso. Marca cada semana como completada cuando termines de impartirla.`
      : generatedCount > 0
      ? `Tienes materiales listos. Cuando empieces a usar una semana en clases, márcala como "En uso".`
      : "Aprueba las semanas propuestas para poder generar materiales con Profe A+.";

  const METRICS = [
    { label: "Propuestas", count: proposedCount, color: "text-blue-600" },
    { label: "Aprobadas", count: approvedCount, color: "text-green-600" },
    { label: "Con materiales", count: generatedCount, color: "text-indigo-600" },
    { label: "En uso", count: inUseCount, color: "text-purple-600" },
    { label: "Completadas", count: completedCount, color: "text-emerald-600" },
  ];

  return (
    <div className="border rounded-lg p-4 bg-card space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Avance del mes</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{summaryText}</p>
        </div>
        {completedCount > 0 && (
          <span className="shrink-0 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
            {completionPercent}% completado
          </span>
        )}
      </div>

      {/* Métricas de semanas */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {METRICS.map(({ label, count, color }) => (
          <div
            key={label}
            className="flex flex-col items-center justify-center border rounded-md p-2 bg-muted/20 text-center"
          >
            <span className={`text-xl font-bold tabular-nums ${color}`}>{count}</span>
            <span className="text-[10px] text-muted-foreground leading-tight mt-0.5">{label}</span>
          </div>
        ))}
      </div>

      {/* Barra de progreso */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {completedCount} de {totalWeeks} semana{totalWeeks !== 1 ? "s" : ""} completada
            {completedCount !== 1 ? "s" : ""}
          </span>
          {inUseCount > 0 && (
            <span className="text-purple-600">
              +{inUseCount} en curso
            </span>
          )}
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${completionPercent}%` }}
          />
          {inUseCount > 0 && (
            <div
              className="h-full rounded-full bg-purple-300 -mt-2 transition-all duration-500"
              style={{ width: `${progressPercent}%`, maxWidth: "100%" }}
            />
          )}
        </div>
      </div>

      {/* Métricas de materiales */}
      {activeMaterials.length > 0 && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground pt-1 border-t">
          <span>
            <strong className="text-foreground tabular-nums">{activeMaterials.length}</strong>{" "}
            material{activeMaterials.length !== 1 ? "es" : ""} generado{activeMaterials.length !== 1 ? "s" : ""}
          </span>
          {approvedMaterialsCount > 0 && (
            <span className="text-green-700">
              <strong className="tabular-nums">{approvedMaterialsCount}</strong> aprobado{approvedMaterialsCount !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
