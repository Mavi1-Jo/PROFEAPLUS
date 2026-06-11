"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Play, CheckCircle2, Loader2 } from "lucide-react";
import { advanceMonthlyPlanWeekStatus } from "@/app/actions/monthly-planning";
import type { MonthlyPlanWeek } from "@/app/actions/monthly-planning";

interface MonthlyPlanWeekStatusActionsProps {
  week: MonthlyPlanWeek;
}

export function MonthlyPlanWeekStatusActions({ week }: MonthlyPlanWeekStatusActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const status = week.status;

  if (status !== "generated" && status !== "in_use") return null;

  const isGenerated = status === "generated";
  const targetStatus = isGenerated ? "in_use" : "completed";
  const label = isGenerated ? "Marcar en uso" : "Marcar como completada";
  const loadingLabel = isGenerated ? "Marcando..." : "Completando...";

  function handleAdvance() {
    startTransition(async () => {
      const result = await advanceMonthlyPlanWeekStatus(week.id, targetStatus as "in_use" | "completed");
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success(
        isGenerated
          ? "Semana marcada como en uso"
          : "Semana marcada como completada"
      );
      router.refresh();
    });
  }

  return (
    <Button
      type="button"
      variant={isGenerated ? "default" : "outline"}
      onClick={handleAdvance}
      disabled={isPending}
      className="shrink-0 gap-1.5 text-xs h-8"
    >
      {isPending ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin" />
          {loadingLabel}
        </>
      ) : isGenerated ? (
        <>
          <Play className="w-3 h-3" />
          {label}
        </>
      ) : (
        <>
          <CheckCircle2 className="w-3.5 h-3.5" />
          {label}
        </>
      )}
    </Button>
  );
}
