import { getAlerts, getAlertSummary } from "@/app/actions/alerts";
import { AlertsList } from "@/components/alerts/alerts-list";
import type { AlertRow } from "@/components/alerts/alerts-list";
import { RunTaskEngineButton } from "@/components/tasks/run-task-engine-button";
import { RunEarlyWarningButton } from "@/components/alerts/run-early-warning-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Bell, CheckCircle, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export default async function AlertasPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const emptySummary = { open: 0, critical: 0, warning: 0, byType: {} };

  const [allAlerts, summary] = user
    ? await Promise.all([
        getAlerts().catch(() => []),
        getAlertSummary().catch(() => emptySummary),
      ])
    : [[], emptySummary];

  const rows = allAlerts as unknown as AlertRow[];
  const openAlerts = rows.filter((a) => a.status === "open");
  const resolvedAlerts = rows.filter(
    (a) => a.status === "resolved" || a.status === "dismissed"
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Bell className="w-7 h-7 sm:w-8 sm:h-8" />
            Alertas y Acompañamiento
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Detección temprana basada en factores observables de rendimiento, asistencia y entregas.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <RunEarlyWarningButton label="Evaluar señales de acompañamiento" />
          <RunTaskEngineButton label="Generar pendientes desde alertas" />
        </div>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí verás alertas académicas detectadas con IA.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para detectar alertas reales de ausencias, notas y pendientes.
          </p>
        </div>
      )}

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
