"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PLANS, PlanType, getPlanLimits } from "@/lib/plans";
import { Loader2, CreditCard, Sparkles, Crown } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";

// Para desarrollo, definimos los datos directamente aquí antes de conectar DB
const mockCurrentPlan: PlanType = "free";
const mockUsage = 2; // de 10

export default function BillingPage() {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();

  const planInfo = getPlanLimits(mockCurrentPlan);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  const handleUpgrade = async (plan: "pro" | "premium") => {
    if (!requireAuth()) return;
    setLoadingPlan(plan);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(data.error || "Algo salió mal.");
      }
    } catch {
      alert("Error iniciando pago.");
    } finally {
      setLoadingPlan(null);
    }
  };

  const formatCLP = (amount: number) => {
    return new Intl.NumberFormat("es-CL", {
      style: "currency",
      currency: "CLP",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="suscripción a PROFEA" />
    <div className="space-y-6 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold tracking-tight">Suscripción y Uso</h1>
      
      {/* Current Usage Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="w-5 h-5" />
            Plan Actual: {planInfo.name}
          </CardTitle>
          <CardDescription>
            Uso mensual de la plataforma
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-between text-sm">
            <span>{mockUsage} acciones usadas</span>
            <span>Límite: {planInfo.limit} acciones</span>
          </div>
          <Progress value={(mockUsage / planInfo.limit) * 100} className="w-full" />
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Pro Plan */}
        <Card className="relative overflow-hidden border-blue-200 hover:shadow-lg transition-shadow">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-500" />
              {PLANS.pro.name}
            </CardTitle>
            <CardDescription>Hasta {PLANS.pro.limit} acciones mensuales</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-bold text-blue-600">
              {formatCLP(PLANS.pro.price)}<span className="text-sm font-normal text-muted-foreground">/mes</span>
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Generación con estilo personal</li>
              <li>Export a PDF y Word</li>
              <li>Soporte de rúbricas</li>
              <li>Evaluación con imágenes/PDF</li>
            </ul>
          </CardContent>
          <CardFooter>
            <Button
              type="button"
              className="w-full gap-2"
              onClick={() => handleUpgrade("pro")}
              disabled={loadingPlan !== null || mockCurrentPlan === "pro"}
            >
              {loadingPlan === "pro" ? <><Loader2 className="w-4 h-4 animate-spin" /> Redirigiendo...</> : "Mejorar a Pro"}
            </Button>
          </CardFooter>
        </Card>

        {/* Premium Plan */}
        <Card className="relative overflow-hidden border-purple-200 hover:shadow-lg transition-shadow">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-pink-500" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-purple-500" />
              {PLANS.premium.name}
            </CardTitle>
            <CardDescription>Hasta {PLANS.premium.limit} acciones mensuales</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-3xl font-bold text-purple-600">
              {formatCLP(PLANS.premium.price)}<span className="text-sm font-normal text-muted-foreground">/mes</span>
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Todo lo de Pro</li>
              <li>Memoria pedagógica de curso</li>
              <li>Filtro anti-error antes de enviar</li>
              <li>Soporte prioritario</li>
            </ul>
          </CardContent>
          <CardFooter>
            <Button
              type="button"
              className="w-full gap-2"
              variant="default"
              onClick={() => handleUpgrade("premium")}
              disabled={loadingPlan !== null || mockCurrentPlan === "premium"}
            >
              {loadingPlan === "premium" ? <><Loader2 className="w-4 h-4 animate-spin" /> Redirigiendo...</> : "Mejorar a Premium"}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <p className="text-xs text-center text-muted-foreground">
        Los pagos son procesados de forma segura por MercadoPago. Puedes cancelar en cualquier momento.
      </p>
    </div>
    </>
  );
}
