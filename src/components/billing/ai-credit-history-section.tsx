import { History, TrendingDown, TrendingUp, Clock, AlertCircle } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AiCreditHistoryState } from "@/app/actions/ai-credit-history";

interface AiCreditHistorySectionProps {
  state: AiCreditHistoryState;
}

function formatCredits(n: number): string {
  return new Intl.NumberFormat("es-CL").format(Math.abs(n));
}

function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat("es-CL", { dateStyle: "medium" }).format(
    new Date(dateStr)
  );
}

function formatPlanType(planType: string): string {
  const labels: Record<string, string> = {
    aula: "Aula",
    avanza: "Avanza",
    potencia: "Potencia",
    admin: "Admin",
    demo: "Demo",
    free: "Gratuito",
  };
  return labels[planType] ?? planType;
}

function formatSourceType(sourceType: string): string {
  const labels: Record<string, string> = {
    monthly_plan: "Créditos del plan",
    recharge: "Recarga",
    promo: "Promoción",
    manual_adjustment: "Ajuste interno",
    refund: "Devolución",
  };
  return labels[sourceType] ?? "Otro";
}

export function AiCreditHistorySection({ state }: AiCreditHistorySectionProps) {
  if (!state.available) {
    if (state.reason === "engine_unavailable") {
      return (
        <div className="flex items-start gap-3 p-4 rounded-lg bg-muted border text-muted-foreground">
          <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium text-foreground">Historial de Créditos IA</p>
            <p className="text-sm mt-0.5">No disponible temporalmente.</p>
          </div>
        </div>
      );
    }
    if (state.reason === "no_data") {
      return (
        <div className="text-sm text-muted-foreground p-4 text-center">
          Aún no tienes movimientos de Créditos IA.
        </div>
      );
    }
    // ui_disabled, enforcement_disabled, not_authenticated — hide silently
    return null;
  }

  const { balance, activeLots, recentMovements } = state;

  const hasLots = activeLots.length > 0;
  const hasMovements = recentMovements.length > 0;

  if (!hasLots && !hasMovements && balance.currentBalance === 0 && balance.monthlyGrant === 0) {
    return (
      <div className="text-sm text-muted-foreground p-4 text-center border rounded-lg">
        Aún no tienes movimientos de Créditos IA.
      </div>
    );
  }

  const renewalDate = balance.periodEnd
    ? formatDate(balance.periodEnd)
    : null;

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold flex items-center gap-2">
        <History className="w-5 h-5 text-muted-foreground" />
        Historial de Créditos IA
      </h2>

      {/* Balance summary */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Resumen</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Disponibles</p>
              <p className="text-lg font-bold mt-0.5">
                {formatCredits(balance.currentBalance)} cr
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Créditos del plan</p>
              <p className="text-lg font-semibold mt-0.5">
                {formatCredits(balance.monthlyGrant)} cr
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Usados este período</p>
              <p className="text-lg font-semibold mt-0.5">
                {formatCredits(balance.usedThisPeriod)} cr
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Plan</p>
              <p className="text-lg font-semibold mt-0.5">
                {formatPlanType(balance.planType)}
              </p>
            </div>
          </div>
          {renewalDate && (
            <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Renovación: {renewalDate}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Active lots */}
      {hasLots && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Lotes activos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground border-b">
                    <th className="pb-2 font-medium">Origen</th>
                    <th className="pb-2 font-medium text-right">Restantes</th>
                    <th className="pb-2 font-medium text-right">Total</th>
                    <th className="pb-2 font-medium text-right">Vence</th>
                  </tr>
                </thead>
                <tbody>
                  {activeLots.map((lot) => (
                    <tr key={lot.id} className="border-b last:border-0">
                      <td className="py-2">{formatSourceType(lot.sourceType)}</td>
                      <td className="py-2 text-right font-medium">
                        {formatCredits(lot.creditsRemaining)} cr
                      </td>
                      <td className="py-2 text-right text-muted-foreground">
                        {formatCredits(lot.creditsGranted)} cr
                      </td>
                      <td className="py-2 text-right text-muted-foreground">
                        {lot.expiresAt ? formatDate(lot.expiresAt) : "Sin vencimiento"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent movements */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Últimos movimientos</CardTitle>
        </CardHeader>
        <CardContent>
          {hasMovements ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground border-b">
                    <th className="pb-2 font-medium">Fecha</th>
                    <th className="pb-2 font-medium">Movimiento</th>
                    <th className="pb-2 font-medium text-right">Créditos</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMovements.map((mov) => {
                    const isPositive = mov.amount > 0;
                    const isNeutral = mov.amount === 0;
                    return (
                      <tr key={mov.id} className="border-b last:border-0">
                        <td className="py-2 text-muted-foreground whitespace-nowrap">
                          {formatDate(mov.createdAt)}
                        </td>
                        <td className="py-2">{mov.label}</td>
                        <td className="py-2 text-right font-medium whitespace-nowrap">
                          {isNeutral ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <span
                              className={
                                isPositive ? "text-green-600" : "text-red-600"
                              }
                            >
                              <span className="inline-flex items-center gap-0.5">
                                {isPositive ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : (
                                  <TrendingDown className="w-3 h-3" />
                                )}
                                {isPositive ? "+" : "−"}
                                {formatCredits(mov.amount)} cr
                              </span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              Aún no hay movimientos recientes.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
