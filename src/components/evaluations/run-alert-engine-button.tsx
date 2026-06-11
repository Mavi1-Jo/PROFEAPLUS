"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Bell, Loader2 } from "lucide-react";
import { runAlertEngineForEvaluation } from "@/app/actions/alerts";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface RunAlertEngineButtonProps {
  evaluationId: string;
}

export function RunAlertEngineButton({ evaluationId }: RunAlertEngineButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [running, setRunning] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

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

  async function handleRun() {
    if (!requireAuth()) return;
    setRunning(true);
    try {
      const result = await runAlertEngineForEvaluation(evaluationId);
      toast.success(
        `Motor de alertas ejecutado: ${result.alertsCreated} nuevas, ${result.alertsExisting} existentes, ${result.alertsResolved} resueltas`
      );
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(getFriendlyAiErrorMessage(err));
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="detección de alertas con IA"
      />
      <Button
        type="button"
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
    </>
  );
}
