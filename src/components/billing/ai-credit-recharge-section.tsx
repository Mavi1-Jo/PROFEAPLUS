"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Zap, Star } from "lucide-react";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createCreditRechargeCheckout } from "@/app/actions/ai-credit-recharges";
import type { CreditRechargeUiState } from "@/app/actions/ai-credit-recharges";

function formatCLP(amount: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: 0,
  }).format(amount);
}

function formatCredits(n: number): string {
  return new Intl.NumberFormat("es-CL").format(n);
}

interface AiCreditRechargeSectionProps {
  state: CreditRechargeUiState;
}

const RECOMMENDED_CODE = "recharge_3000_90d";

export function AiCreditRechargeSection({ state }: AiCreditRechargeSectionProps) {
  const [loadingCode, setLoadingCode] = useState<string | null>(null);

  const handleBuy = async (code: string) => {
    setLoadingCode(code);
    try {
      const { url } = await createCreditRechargeCheckout(code);
      window.location.assign(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al iniciar el pago.");
      setLoadingCode(null);
    }
  };

  if (!state.available) return null;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Zap className="w-5 h-5 text-yellow-500" />
          Recargas de Créditos IA
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Suma créditos adicionales a tu saldo. Válidos por 90 días,
          independientes de tu plan mensual.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {state.products.map((product) => {
          const isRecommended = product.code === RECOMMENDED_CODE;
          const isLoading = loadingCode === product.code;
          const isAnyLoading = loadingCode !== null;

          return (
            <Card
              key={product.code}
              className={`relative overflow-hidden transition-shadow hover:shadow-lg ${
                isRecommended ? "border-yellow-400 ring-1 ring-yellow-400" : ""
              }`}
            >
              {isRecommended && (
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-yellow-400 to-orange-400" />
              )}
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>{formatCredits(product.credits)} créditos</span>
                  {isRecommended && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium border border-yellow-400 text-yellow-600 rounded-full px-2 py-0.5">
                      <Star className="w-3 h-3" />
                      Recomendado
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-3">
                <p className="text-2xl font-bold">{formatCLP(product.priceCLP)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Válidos por {product.expiresAfterDays} días
                </p>
              </CardContent>
              <CardFooter>
                <Button
                  className="w-full"
                  variant={isRecommended ? "default" : "outline"}
                  onClick={() => handleBuy(product.code)}
                  disabled={isAnyLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Redirigiendo...
                    </>
                  ) : (
                    "Comprar"
                  )}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        Los pagos se procesan de forma segura por MercadoPago. Los créditos se
        acreditan automáticamente tras confirmar el pago.
      </p>
    </div>
  );
}
