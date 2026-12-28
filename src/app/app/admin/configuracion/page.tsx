import { requireAdmin } from "@/lib/admin-access";
import { getDataRetentionDryRun } from "@/app/actions/data-retention";
import { previewMonthlyUsageAggregation } from "@/app/actions/monthly-usage-aggregation";
import { formatRetentionCutoff } from "@/lib/data-retention";
import { summarizePreviewRows, formatAggregationMonth, getDefaultAggregationBeforeMonth } from "@/lib/monthly-usage-aggregation";
import { Settings2, Shield, AlertTriangle, DatabaseZap, Info, BarChart3 } from "lucide-react";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export default async function ConfiguracionAdminPage() {
  await requireAdmin();

  let retentionResults: Awaited<ReturnType<typeof getDataRetentionDryRun>> = [];
  let retentionError: string | null = null;
  try {
    retentionResults = await getDataRetentionDryRun();
  } catch (err) {
    console.error("[ADMIN_RETENTION_UI_ERROR]", safeErrorInfo(err));
    retentionError =
      "No fue posible calcular la retención en este momento. Revisa migraciones pendientes o variables de conexión.";
  }

  const beforeMonth = getDefaultAggregationBeforeMonth();
  let aggregationPreview: Awaited<ReturnType<typeof previewMonthlyUsageAggregation>> = [];
  let aggregationError: string | null = null;
  try {
    aggregationPreview = await previewMonthlyUsageAggregation({ beforeMonth });
  } catch (err) {
    console.error("[ADMIN_AGGREGATION_PREVIEW_ERROR]", safeErrorInfo(err));
    aggregationError =
      "No fue posible calcular la preview de agregación. Verifica que la migración 20260509110000 esté aplicada.";
  }
  const aggSummary = summarizePreviewRows(aggregationPreview);

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-6">
      <div className="flex items-center gap-3">
        <Settings2 className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Configuración interna</h1>
      </div>
      <p className="text-muted-foreground">
        Configuración administrativa protegida de PROFEA A+.
      </p>

      {/* Acceso administrador */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-amber-600" />
          <h2 className="font-semibold text-amber-900 dark:text-amber-200">Acceso administrador</h2>
        </div>

        <div className="space-y-3 text-sm text-amber-800 dark:text-amber-300">
          <p>
            Los administradores se definen en la tabla segura{" "}
            <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">
              public.admin_users
            </code>{" "}
            en Supabase. Esta es la fuente canónica y permanente.
          </p>
          <p>
            Para bootstrap inicial o emergencia, se puede usar la variable de entorno{" "}
            <strong>server-only</strong>{" "}
            <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">
              ADMIN_EMAIL_ALLOWLIST
            </code>{" "}
            en Vercel o <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">.env.local</code>.
          </p>

          <div className="rounded border border-amber-200 dark:border-amber-800 bg-amber-100/50 dark:bg-amber-900/50 p-3 font-mono text-xs">
            ADMIN_EMAIL_ALLOWLIST=admin1@tudominio.com,admin2@tudominio.com
          </div>

          <div className="flex gap-2 pt-1">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">Reglas de seguridad obligatorias:</p>
              <ul className="list-disc pl-4 space-y-1 text-xs">
                <li>
                  Nunca usar{" "}
                  <code className="bg-amber-100 dark:bg-amber-900 px-0.5 rounded">NEXT_PUBLIC_*</code>{" "}
                  para correos admin — quedarían expuestos al navegador.
                </li>
                <li>Nunca validar permisos admin solo desde el cliente.</li>
                <li>La protección real está en el layout server-side de <code className="bg-amber-100 dark:bg-amber-900 px-0.5 rounded">/app/admin/</code>.</li>
                <li>El sidebar solo oculta visualmente — no es la capa de seguridad.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
            Para agregar un admin — ejecutar en Supabase SQL Editor:
          </p>
          <pre className="text-xs bg-amber-100 dark:bg-amber-900 rounded p-3 overflow-auto whitespace-pre-wrap">
{`INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('admin@tudominio.com', 'superadmin', true, 'Bootstrap inicial')
ON CONFLICT (email) DO UPDATE
  SET role = excluded.role,
      is_active = excluded.is_active,
      notes = excluded.notes;`}
          </pre>
        </div>
      </div>

      {/* Retención de datos */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <DatabaseZap className="w-5 h-5 text-muted-foreground" />
          <h2 className="font-semibold">Mantenimiento de datos y retención</h2>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Esta revisión no elimina información. Solo estima cuántos registros antiguos
            podrían limpiarse según la política de retención.
          </span>
        </div>

        {retentionError ? (
          <p className="text-sm text-destructive">{retentionError}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Dato</th>
                  <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Política</th>
                  <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Fecha de corte</th>
                  <th className="text-right py-2 font-medium text-muted-foreground">Filas afectadas</th>
                </tr>
              </thead>
              <tbody>
                {retentionResults.map((r) => (
                  <tr key={r.target} className="border-b border-border/50 hover:bg-muted/30">
                    <td className="py-2 pr-4 font-mono text-muted-foreground">{r.target}</td>
                    <td className="py-2 pr-4 text-foreground">{r.policy}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{formatRetentionCutoff(r.cutoffDate)}</td>
                    <td className={`py-2 text-right font-semibold tabular-nums ${(r.matchingRows ?? 1) > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                      {r.matchingRows ?? "Sin dato"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-start gap-2 pt-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-muted-foreground mt-0.5" />
          <p className="text-xs text-muted-foreground">
            La ejecución real de limpieza está deshabilitada en esta interfaz. Requiere
            confirmación manual vía código o endpoint admin dedicado.
          </p>
        </div>
      </div>

      {/* Agregación mensual de uso */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-muted-foreground" />
          <h2 className="font-semibold">Agregación mensual de uso</h2>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Esta acción resume eventos antiguos de uso por mes y tipo. No elimina eventos detallados.
            Corte: eventos anteriores a <strong>{formatAggregationMonth(beforeMonth)}</strong>.
          </span>
        </div>

        {aggregationError ? (
          <p className="text-sm text-destructive">{aggregationError}</p>
        ) : aggregationPreview.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No hay eventos de uso anteriores a {formatAggregationMonth(beforeMonth)} para agregar.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-accent/40 rounded-lg p-2.5">
                <p className="text-xs text-muted-foreground">Eventos totales</p>
                <p className="text-lg font-bold tabular-nums">{aggSummary.totalEvents}</p>
              </div>
              <div className="bg-accent/40 rounded-lg p-2.5">
                <p className="text-xs text-muted-foreground">Unidades totales</p>
                <p className="text-lg font-bold tabular-nums">{aggSummary.totalUnits}</p>
              </div>
              <div className="bg-accent/40 rounded-lg p-2.5">
                <p className="text-xs text-muted-foreground">Meses distintos</p>
                <p className="text-lg font-bold tabular-nums">{aggSummary.distinctMonths}</p>
              </div>
              <div className="bg-accent/40 rounded-lg p-2.5">
                <p className="text-xs text-muted-foreground">Tipos de evento</p>
                <p className="text-lg font-bold tabular-nums">{aggSummary.distinctEventTypes}</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Mes</th>
                    <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Tipo de evento</th>
                    <th className="text-right py-2 pr-4 font-medium text-muted-foreground">Eventos</th>
                    <th className="text-right py-2 font-medium text-muted-foreground">Unidades</th>
                  </tr>
                </thead>
                <tbody>
                  {aggregationPreview.map((r, i) => (
                    <tr key={i} className="border-b border-border/50 hover:bg-muted/30">
                      <td className="py-2 pr-4 text-muted-foreground">{formatAggregationMonth(r.month_start)}</td>
                      <td className="py-2 pr-4 font-mono text-foreground">{r.event_type}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{r.event_count}</td>
                      <td className="py-2 text-right tabular-nums">{r.total_units}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2 pt-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-muted-foreground mt-0.5" />
          <p className="text-xs text-muted-foreground">
            La ejecución real de agregación está deshabilitada en esta interfaz. Usar
            <code className="mx-1 bg-muted px-1 rounded">runMonthlyUsageAggregation</code>
            desde código o endpoint admin dedicado.
          </p>
        </div>
      </div>
    </div>
  );
}
