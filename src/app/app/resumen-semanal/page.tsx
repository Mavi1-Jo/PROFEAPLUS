import { getWeeklySummaries } from "@/app/actions/weekly-summary";
import { getCurrentWeekRange } from "@/lib/week-range";
import { GenerateWeeklySummaryButton } from "@/components/weekly-summary/generate-weekly-summary-button";
import { WeeklySummaryCard } from "@/components/weekly-summary/weekly-summary-card";
import { BarChart3, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";

export default async function ResumenSemanalPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicAppEmptyState
        title="Tu resumen semanal con narrativa IA"
        description="Cada semana PROFEA genera un análisis narrativo conectado: alertas, evaluaciones, pendientes y comunicaciones en un solo resumen."
        featureList={["Resumen narrativo generado con IA", "Conecta datos de toda la semana", "Histórico de resúmenes anteriores"]}
      />
    );
  }

  const summaries = await getWeeklySummaries();
  const { weekStart, weekEnd } = getCurrentWeekRange();

  const currentWeekSummary = summaries.find(
    (s) => s.week_start === weekStart && s.week_end === weekEnd
  );

  const pastSummaries = summaries.filter(
    (s) => !(s.week_start === weekStart && s.week_end === weekEnd)
  );

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-8 h-8" /> Resumen Semanal
          </h1>
          <p className="text-muted-foreground mt-2">
            Panorama conectado de la semana: alertas, pendientes, evaluaciones y comunicaciones.
          </p>
        </div>
        <GenerateWeeklySummaryButton weekStart={weekStart} weekEnd={weekEnd} />
      </div>

      {/* Current week */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Semana actual</h2>

        {currentWeekSummary ? (
          <WeeklySummaryCard summary={currentWeekSummary} defaultExpanded />
        ) : (
          <Card className="border-dashed">
            <CardContent className="pt-6 text-center space-y-3">
              <Info className="w-8 h-8 text-muted-foreground mx-auto" />
              <p className="text-sm text-muted-foreground">
                Aún no hay resumen para esta semana. Pulsa <strong>Generar resumen semanal</strong> para
                recopilar los datos actuales.
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Past weeks */}
      {pastSummaries.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Semanas anteriores</h2>
          <div className="grid gap-4">
            {pastSummaries.map((summary) => (
              <WeeklySummaryCard key={summary.id} summary={summary} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
