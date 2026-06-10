import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PLANS, getPlanLimits } from "@/lib/plans";
import type { PlanType } from "@/lib/plans";
import { CreditCard, Sparkles, Crown, CheckCircle, Clock, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMonthlyUsage } from "@/lib/usage";
import { UpgradePlanButton } from "@/components/billing/upgrade-plan-button";
import { AiCreditRechargeSection } from "@/components/billing/ai-credit-recharge-section";
import { getCreditRechargeUiState } from "@/app/actions/ai-credit-recharges";
import { AiCreditHistorySection } from "@/components/billing/ai-credit-history-section";
import { getAiCreditHistoryState } from "@/app/actions/ai-credit-history";

function formatCLP(amount: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: 0,
  }).format(amount);
}

type MpStatus = "approved" | "pending" | "failed";

function MpStatusBanner({ status }: { status: MpStatus }) {
  if (status === "approved") {
    return (
      <div className="flex items-start gap-3 p-4 rounded-lg bg-green-50 border border-green-200 text-green-800">
        <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">Pago recibido</p>
          <p className="text-sm mt-0.5">
            Tu pago fue procesado correctamente. Los Créditos IA serán acreditados
            en tu saldo en unos momentos.
          </p>
        </div>
      </div>
    );
  }
  if (status === "pending") {
    return (
      <div className="flex items-start gap-3 p-4 rounded-lg bg-yellow-50 border border-yellow-200 text-yellow-800">
        <Clock className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">Pago en proceso</p>
          <p className="text-sm mt-0.5">
            Tu pago está siendo verificado por MercadoPago. Recibirás los Créditos
            IA automáticamente cuando se confirme.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800">
      <XCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
      <div>
        <p className="font-medium">Pago no procesado</p>
        <p className="text-sm mt-0.5">
          No se pudo completar el pago. No se realizó ningún cargo. Puedes
          intentarlo nuevamente.
        </p>
      </div>
    </div>
  );
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [resolvedParams, rechargeState, historyState, supabase] = await Promise.all([
    searchParams,
    getCreditRechargeUiState(),
    getAiCreditHistoryState(),
    createClient(),
  ]);

  const { data: { user } } = await supabase.auth.getUser();

  let currentPlan: PlanType = "free";
  let usage = 0;

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("user_id", user.id)
      .single();
    currentPlan = ((profile?.plan as PlanType) || "free");
    usage = await getMonthlyUsage(user.id);
  }

  const planInfo = getPlanLimits(currentPlan);
  const isAuthenticated = !!user;
  const usagePercent = Math.min((usage / planInfo.limit) * 100, 100);

  const rawMpStatus = resolvedParams.mp_status;
  const mpStatus = (
    ["approved", "pending", "failed"].includes(rawMpStatus as string)
      ? rawMpStatus
      : null
  ) as MpStatus | null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <CreditCard className="w-8 h-8" /> Plan y facturación
        </h1>
        <p className="text-muted-foreground mt-2">
          Revisa tu plan, uso mensual y opciones para ampliar las funciones de Profe A+.
        </p>
      </div>

      {mpStatus && <MpStatusBanner status={mpStatus} />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="w-5 h-5" />
            Plan Actual: {planInfo.name}
          </CardTitle>
          <CardDescription>Uso mensual de la plataforma</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-between text-sm">
            <span>{usage} acciones usadas</span>
            <span>Límite: {planInfo.limit} acciones</span>
          </div>
          <Progress value={usagePercent} className="w-full" />
        </CardContent>
      </Card>

      <Card className="border-blue-200 bg-blue-50/50 dark:bg-blue-950/20">
        <CardHeader>
          <CardTitle className="text-blue-700 dark:text-blue-400">
            Estamos actualizando los planes de Profe A+
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-blue-900/80 dark:text-blue-200/80">
          <p>
            Pronto verás aquí el nuevo plan PROFEA+ con acceso mensual simple, sin créditos ni recargas.
          </p>
          <p className="font-medium">
            Tu acceso actual sigue funcionando normalmente.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
