"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Bell, Loader2 } from "lucide-react";
import { runAlertEngineForEvaluation } from "@/app/actions/alerts";

interface RunAlertEngineButtonProps {
  evaluationId: string;
}

export function RunAlertEngineButton({ evaluationId }: RunAlertEngineButtonProps) {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  async function handleRun() {
    setRunning(true);
    try {
      const result = await runAlertEngineForEvaluation(evaluationId);
      toast.success(
        `Motor de alertas ejecutado: ${result.alertsCreated} nuevas, ${result.alertsExisting} existentes, ${result.alertsResolved} resueltas`
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al ejecutar motor de alertas");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="gap-1.5 text-xs"
      onClick={handleRun}
      disabled={running}
    >
      {running ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Bell className="w-3.5 h-3.5" />
      )}
      Detectar alertas
    </Button>
  );
}
