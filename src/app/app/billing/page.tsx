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

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="relative overflow-hidden border-blue-200 hover:shadow-lg transition-shadow">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-500" />
              {PLANS.aula.name}
            </CardTitle>
            <CardDescription>{PLANS.aula.creditsMonthly.toLocaleString("es-CL")} Créditos IA/mes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-bold text-blue-600">
              {formatCLP(PLANS.aula.price)}<span className="text-sm font-normal text-muted-foreground">/mes</span>
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Generación con estilo personal</li>
              <li>Export a PDF y Word</li>
              <li>Soporte de rúbricas</li>
              <li>Evaluación con imágenes/PDF</li>
            </ul>
          </CardContent>
          <CardFooter>
            <UpgradePlanButton plan="aula" currentPlan={currentPlan} isAuthenticated={isAuthenticated} />
          </CardFooter>
        </Card>

        <Card className="relative overflow-hidden border-indigo-200 hover:shadow-lg transition-shadow">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-500" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              {PLANS.avanza.name}
            </CardTitle>
            <CardDescription>{PLANS.avanza.creditsMonthly.toLocaleString("es-CL")} Créditos IA/mes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-bold text-indigo-600">
              {formatCLP(PLANS.avanza.price)}<span className="text-sm font-normal text-muted-foreground">/mes</span>
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Todo lo de Aula</li>
              <li>Resúmenes semanales IA</li>
              <li>Banco de preguntas ampliado</li>
              <li>Documentos institucionales</li>
            </ul>
          </CardContent>
          <CardFooter>
            <UpgradePlanButton plan="avanza" currentPlan={currentPlan} isAuthenticated={isAuthenticated} />
          </CardFooter>
        </Card>

        <Card className="relative overflow-hidden border-purple-200 hover:shadow-lg transition-shadow">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-pink-500" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-purple-500" />
              {PLANS.potencia.name}
            </CardTitle>
            <CardDescription>{PLANS.potencia.creditsMonthly.toLocaleString("es-CL")} Créditos IA/mes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-bold text-purple-600">
              {formatCLP(PLANS.potencia.price)}<span className="text-sm font-normal text-muted-foreground">/mes</span>
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Todo lo de Avanza</li>
              <li>Memoria pedagógica de curso</li>
              <li>Filtro anti-error antes de enviar</li>
              <li>Soporte prioritario</li>
            </ul>
          </CardContent>
          <CardFooter>
            <UpgradePlanButton plan="potencia" currentPlan={currentPlan} isAuthenticated={isAuthenticated} />
          </CardFooter>
        </Card>
      </div>

      <AiCreditRechargeSection state={rechargeState} />

      <AiCreditHistorySection state={historyState} />

      <p className="text-xs text-center text-muted-foreground">
        Los pagos son procesados de forma segura por MercadoPago. Puedes cancelar en cualquier momento.
      </p>
    </div>
  );
}
