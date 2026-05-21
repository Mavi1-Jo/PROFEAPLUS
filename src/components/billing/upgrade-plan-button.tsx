"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { PLANS, LEGACY_PLAN_ID_MAP, type PlanType, type OfficialPlanId } from "@/lib/plans";

interface UpgradePlanButtonProps {
  plan: OfficialPlanId;
  currentPlan: PlanType;
  isAuthenticated: boolean;
}

function isSamePlan(currentPlan: PlanType, targetPlan: OfficialPlanId): boolean {
  const resolved = (LEGACY_PLAN_ID_MAP[currentPlan] ?? currentPlan) as string;
  return resolved === targetPlan;
}

export function UpgradePlanButton({ plan, currentPlan, isAuthenticated }: UpgradePlanButtonProps) {
  const [loading, setLoading] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  const handleUpgrade = async () => {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return;
    }
    setLoading(true);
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
        toast.error(data.error || "Algo salió mal.");
      }
    } catch {
      toast.error("Error iniciando pago.");
    } finally {
      setLoading(false);
    }
  };

  const isCurrentPlan = isSamePlan(currentPlan, plan);

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="suscripción a Profe A+"
      />
      <Button
        type="button"
        className="w-full gap-2"
        onClick={handleUpgrade}
        disabled={loading || isCurrentPlan}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Redirigiendo...
          </>
        ) : isCurrentPlan ? (
          "Plan actual"
        ) : (
          `Contratar ${PLANS[plan].name}`
        )}
      </Button>
    </>
  );
}
