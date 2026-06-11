import { requireAdmin } from "@/lib/admin-access";
import { getAdminUsageDashboardData, AdminUsageFilters } from "@/app/actions/admin-usage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, Activity, ShieldAlert, Zap, Clock, UserX, AlertTriangle, Info } from "lucide-react";
import { ExportCsvButton } from "@/components/admin/export-csv-button";
import { Button } from "@/components/ui/button";

export default async function AdminUsageDashboard(props: { searchParams?: Promise<Record<string, string | string[] | undefined>> | Record<string, string | string[] | undefined> }) {
  await requireAdmin();

  const searchParams = props.searchParams ? await Promise.resolve(props.searchParams) : {};

  const filters: AdminUsageFilters = {
    range: (searchParams.range as "24h" | "7d" | "30d") || "7d",
    state: (searchParams.state as "all" | "allowed" | "blocked" | "degraded") || "all",
    taskClass: (searchParams.taskClass as string) || "all",
    operation: (searchParams.operation as string) || "all",
  };

  const data = await getAdminUsageDashboardData(filters);

  if (!data.success) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Uso IA y Límites</h1>
        <div className="bg-destructive/15 text-destructive p-4 rounded-md flex items-start gap-3">
          <AlertCircle className="h-5 w-5 mt-0.5" />
          <div>
            <h3 className="font-semibold">Panel no disponible</h3>
            <p className="text-sm">{data.error}</p>
          </div>
        </div>
      </div>
    );
  }

  const { summary, operationUsage, taskClassUsage, tierUsage, recentEvents, activeCooldownsList, availableTaskClasses, availableOperations, alerts } = data;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Uso IA y Límites</h1>
          <p className="text-muted-foreground mt-2">
            Panel interno para monitorear uso IA, límites temporales y señales de abuso.
          </p>
        </div>
        <ExportCsvButton data={(recentEvents as Record<string, unknown>[]) || []} />
      </div>

      <Card className="bg-secondary/20">
        <CardContent className="pt-6">
          <form method="get" className="flex flex-wrap gap-4 items-end">
            <div className="space-y-1">
              <label htmlFor="range" className="text-sm font-medium">Rango Temporal</label>
              <select name="range" id="range" defaultValue={filters.range} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-w-[150px]">
                <option value="24h">Últimas 24h</option>
                <option value="7d">Últimos 7 días</option>
                <option value="30d">Últimos 30 días</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="state" className="text-sm font-medium">Estado</label>
              <select name="state" id="state" defaultValue={filters.state} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-w-[150px]">
                <option value="all">Todos</option>
                <option value="allowed">Permitidos</option>
                <option value="blocked">Bloqueados</option>
                <option value="degraded">Degradados</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="taskClass" className="text-sm font-medium">Task Class</label>
              <select name="taskClass" id="taskClass" defaultValue={filters.taskClass} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-w-[150px]">
                <option value="all">Todas</option>
                {availableTaskClasses?.map((tc) => (
                  <option key={tc} value={tc}>{tc}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="operation" className="text-sm font-medium">Operación</label>
              <select name="operation" id="operation" defaultValue={filters.operation} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-w-[150px]">
                <option value="all">Todas</option>
                {availableOperations?.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
            </div>
            <Button type="submit">Aplicar Filtros</Button>
            <a href="/app/admin/usage" className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2">
              Limpiar
            </a>
          </form>
        </CardContent>
      </Card>

      {alerts && alerts.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> Alertas Internas
          </h2>
          <p className="text-sm text-muted-foreground">
            Estas alertas son señales internas para revisar límites, configuración o comportamiento de uso. No contienen datos personales ni contenido generado.
          </p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {alerts.map(alert => (
              <div key={alert.id} className={`p-4 rounded-md border-l-4 ${alert.type === 'danger' ? 'bg-destructive/10 border-destructive text-destructive-foreground' : alert.type === 'warning' ? 'bg-amber-500/10 border-amber-500 text-amber-700 dark:text-amber-400' : 'bg-blue-500/10 border-blue-500 text-blue-700 dark:text-blue-400'}`}>
                <div className="flex items-start gap-2">
                  {alert.type === 'danger' ? <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0 text-destructive" /> : alert.type === 'warning' ? <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-500" /> : <Info className="w-5 h-5 mt-0.5 shrink-0 text-blue-500" />}
                  <div>
                    <h4 className="font-semibold">{alert.title}</h4>
                    <p className="text-sm mt-1 opacity-90">{alert.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Eventos Totales (7d)</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalEvents7d || 0}</div>
            <p className="text-xs text-muted-foreground">
              {summary?.totalEvents24h || 0} en últimas 24h
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Usuarios Activos (7d)</CardTitle>
            <UserX className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.uniqueUsers7d || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Bloqueos (7d)</CardTitle>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{summary?.blockedEvents7d || 0}</div>
            <p className="text-xs text-muted-foreground">
              Intentos detenidos por abuso/límite
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Degradaciones (7d)</CardTitle>
            <Zap className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-500">{summary?.degradedEvents7d || 0}</div>
            <p className="text-xs text-muted-foreground">
              Fallback a tier inferior
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Operaciones Más Usadas (7d)</CardTitle>
            <CardDescription>Top 10 operaciones de IA ejecutadas por los usuarios</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operación</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Bloqueados</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {operationUsage?.map((op) => (
                  <TableRow key={op.operation}>
                    <TableCell className="font-medium">{op.operation}</TableCell>
                    <TableCell className="text-right">{op.total}</TableCell>
                    <TableCell className="text-right">
                      {op.blocked > 0 ? (
                        <span className="text-destructive font-bold">{op.blocked}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!operationUsage?.length && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No hay datos en este periodo.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Uso por Tier de Modelo (7d)</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tier</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tierUsage?.map((t) => (
                  <TableRow key={t.modelTier}>
                    <TableCell className="font-medium">{t.modelTier}</TableCell>
                    <TableCell className="text-right">{t.total}</TableCell>
                  </TableRow>
                ))}
                {!tierUsage?.length && (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">
                      No hay datos en este periodo.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>Uso por Clase de Tarea (7d)</CardTitle>
                <CardDescription>Consumo agregado por tipo funcional</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Clase</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Degradadas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taskClassUsage?.map((tc) => (
                  <TableRow key={tc.taskClass}>
                    <TableCell className="font-medium">{tc.taskClass}</TableCell>
                    <TableCell className="text-right">{tc.total}</TableCell>
                    <TableCell className="text-right">
                      {tc.degraded > 0 ? (
                        <span className="text-amber-500 font-bold">{tc.degraded}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!taskClassUsage?.length && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No hay datos en este periodo.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <div>
                <CardTitle>Cooldowns Activos</CardTitle>
                <CardDescription>Usuarios limitados temporalmente</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {activeCooldownsList?.length ? (
              <div className="space-y-4">
                {activeCooldownsList.map((c, i) => (
                  <div key={i} className="flex justify-between items-center border-b pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium text-sm">{c.featureKey}</p>
                      <p className="text-xs text-muted-foreground">{c.reason}</p>
                      <p className="text-xs text-muted-foreground">User: {c.userId}</p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-amber-500 border-amber-500">
                        Hasta {new Date(c.cooldownUntil).toLocaleString('es-CL')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm py-4 text-center">No hay cooldowns activos actualmente.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Últimos Eventos</CardTitle>
          <CardDescription>Historial reciente sin datos sensibles (mostrando {recentEvents?.length || 0})</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Operación</TableHead>
                <TableHead>Tier</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Detalle</TableHead>
                <TableHead>Usuario</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentEvents?.map((ev) => (
                <TableRow key={ev.id}>
                  <TableCell className="text-xs whitespace-nowrap">
                    {new Date(ev.created_at).toLocaleString('es-CL')}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-sm">{ev.operation}</p>
                    <p className="text-xs text-muted-foreground">{ev.task_class}</p>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center rounded-full bg-secondary text-secondary-foreground px-2.5 py-0.5 text-xs font-semibold">{ev.applied_tier}</span>
                    {ev.was_degraded && <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ml-1 text-amber-500">Degradado</span>}
                  </TableCell>
                  <TableCell>
                    {ev.was_blocked ? (
                      <span className="inline-flex items-center rounded-full bg-destructive text-destructive-foreground px-2.5 py-0.5 text-xs font-semibold">Bloqueado</span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-green-600 text-white hover:bg-green-700 px-2.5 py-0.5 text-xs font-semibold">Permitido</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs max-w-[200px] truncate" title={ev.block_reason || "OK"}>
                    {ev.block_reason ? <span className="text-destructive">{ev.block_reason}</span> : <span className="text-muted-foreground">OK (Peso: {ev.task_weight})</span>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {ev.masked_user}
                  </TableCell>
                </TableRow>
              ))}
              {!recentEvents?.length && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No hay eventos recientes.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
