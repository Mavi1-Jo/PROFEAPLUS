"use client";

import { Check, Sparkles, Clock, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { toast } from "sonner";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";
import { CANONICAL_MP_PLAN_AMOUNT } from "@/lib/plans";
import type { PlanKey } from "@/lib/entitlement-service";

const PLAN_NAMES: Record<PlanKey, string> = {
  free: "Gratis",
  profea_plus: "Profe A+",
  admin: "Administrador",
};

interface ProfeaPlusPlanCardProps {
  /** En Chile se muestra el monto que realmente cobra MercadoPago. */
  showChilePrice: boolean;
  currentPlan: PlanKey;
}

export function ProfeaPlusPlanCard({ showChilePrice, currentPlan }: ProfeaPlusPlanCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const isStagingEnabled = process.env.NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT === "true";

  const handleSubscribeClick = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/billing/profea-plus/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Ocurrió un error al procesar el pago");
      }

      if (data.url) {
        window.location.assign(data.url);
      } else {
        throw new Error("No se recibió la URL de pago");
      }
    } catch (error: unknown) {
      console.error("[ProfeaPlusPlanCard] Error:", safeErrorInfo(error));
      toast.error(error instanceof Error ? error.message : "Error al conectar con MercadoPago STAGING");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="border-primary/20 shadow-md relative overflow-hidden max-w-sm mx-auto w-full">
      <div className="absolute top-0 right-0 p-3">
        <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-primary text-primary-foreground">
          Nuevo
        </div>
      </div>
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" /> Profe A+
        </CardTitle>
        <CardDescription>
          Acceso mensual simple para docentes
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <p data-testid="plan-actual" className="text-sm font-medium rounded-lg border bg-muted/50 px-3 py-2">
          Tu plan actual: {PLAN_NAMES[currentPlan]}
        </p>
        <div>
          <span className="text-4xl font-bold">
            {showChilePrice ? `CLP ${CANONICAL_MP_PLAN_AMOUNT.toLocaleString("es-CL")}` : "USD 22"}
          </span>
          <span className="text-muted-foreground">/mes</span>
          <p className="text-sm text-muted-foreground mt-2">
            Un solo plan, acceso mensual simple.
          </p>
        </div>

        <ul className="space-y-2.5 text-sm">
          {[
            "Planificación mensual y semanal",
            "Preparación de pruebas",
            "Evaluaciones y diagnóstico",
            "Reportes e informes automatizados",
            "Exportaciones a DOCX/PDF",
            "IA bajo uso justo",
            "Historial y biblioteca docente",
          ].map((feature, i) => (
            <li key={i} className="flex items-start gap-2">
              <Check className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter className="flex flex-col gap-3">
        {isStagingEnabled ? (
          <Button 
            className="w-full" 
            onClick={handleSubscribeClick}
            disabled={isLoading}
          >
            {isLoading ? "Cargando checkout..." : "Probar suscripción en STAGING"}
          </Button>
        ) : (
          <Button className="w-full" disabled>
            Activación próximamente
          </Button>
        )}
        
        {isStagingEnabled ? (
          <div className="flex items-start gap-2 text-xs text-yellow-800 bg-yellow-50 p-2.5 rounded-lg border border-yellow-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-yellow-600 mt-0.5" />
            <p>
              <strong>Modo de prueba activo.</strong> Estás iniciando un pago en entorno STAGING de MercadoPago. No se usarán fondos reales.
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 p-2.5 rounded-lg border">
            <Clock className="w-4 h-4 shrink-0 text-muted-foreground/70 mt-0.5" />
            <p>
              El nuevo plan Profe A+ estará disponible cuando finalice la migración segura de pagos. Tu acceso actual seguirá funcionando normalmente.
            </p>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
