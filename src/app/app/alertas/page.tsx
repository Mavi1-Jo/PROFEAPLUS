import { getAlerts, getAlertSummary } from "@/app/actions/alerts";
import { AlertsList } from "@/components/alerts/alerts-list";
import type { AlertRow } from "@/components/alerts/alerts-list";
import { RunTaskEngineButton } from "@/components/tasks/run-task-engine-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Bell, CheckCircle, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PublicAppEmptyState } from "@/components/auth/public-app-empty-state";

export default async function AlertasPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PublicAppEmptyState
        title="Detecta alertas académicas con IA"
        description="PROFEA analiza ausencias, notas y pendientes para generarte alertas accionables automáticamente."
        featureList={["Detección automática de riesgo", "Alertas críticas y preventivas", "Historial de seguimiento"]}
      />
    );
  }

  const [allAlerts, summary] = await Promise.all([
    getAlerts().catch(() => []),
    getAlertSummary().catch(() => ({ open: 0, critical: 0, warning: 0, byType: {} })),
  ]);

  const rows = allAlerts as unknown as AlertRow[];
  const openAlerts = rows.filter((a) => a.status === "open");
  const resolvedAlerts = rows.filter(
    (a) => a.status === "resolved" || a.status === "dismissed"
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Bell className="w-6 h-6" />
          Alertas
        </h1>
        <RunTaskEngineButton label="Generar pendientes desde alertas" />
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <Bell className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
            <p className="text-2xl font-bold">{summary.open}</p>
            <p className="text-xs text-muted-foreground">Abiertas</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <AlertCircle className="w-5 h-5 mx-auto text-red-500 mb-1" />
            <p className="text-2xl font-bold text-red-600">{summary.critical}</p>
            <p className="text-xs text-muted-foreground">Críticas</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <AlertCircle className="w-5 h-5 mx-auto text-amber-500 mb-1" />
            <p className="text-2xl font-bold text-amber-600">{summary.warning}</p>
            <p className="text-xs text-muted-foreground">Advertencias</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4 text-center">
            <CheckCircle className="w-5 h-5 mx-auto text-green-500 mb-1" />
            <p className="text-2xl font-bold text-green-600">{resolvedAlerts.length}</p>
            <p className="text-xs text-muted-foreground">Resueltas/Desc.</p>
          </CardContent>
        </Card>
      </div>

      {/* Por tipo */}
      {Object.keys(summary.byType).length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Info className="w-4 h-4" />
              Por tipo (abiertas)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-2">
              {Object.entries(summary.byType).map(([type, count]) => (
                <span
                  key={type}
                  className="text-xs px-2 py-1 bg-muted rounded-md font-medium"
                >
                  {type}: {count}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Alertas abiertas */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Alertas abiertas</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <AlertsList alerts={openAlerts} />
        </CardContent>
      </Card>

      {/* Historial */}
      {resolvedAlerts.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-muted-foreground">Historial (resueltas y descartadas)</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <AlertsList alerts={resolvedAlerts} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
