import { requireAdmin } from "@/lib/admin-access";
import { getAdminUsageDashboardData } from "@/app/actions/admin-usage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, Activity, ShieldAlert, Zap, Clock, UserX } from "lucide-react";

export default async function AdminUsageDashboard() {
  await requireAdmin();

  const data = await getAdminUsageDashboardData();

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

  const { summary, operationUsage, taskClassUsage, tierUsage, recentEvents, activeCooldownsList } = data;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Uso IA y Límites</h1>
        <p className="text-muted-foreground mt-2">
          Panel interno para monitorear uso IA, límites temporales y señales de abuso.
        </p>
      </div>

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
          <CardDescription>Historial reciente sin datos sensibles (mostrando 20)</CardDescription>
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
