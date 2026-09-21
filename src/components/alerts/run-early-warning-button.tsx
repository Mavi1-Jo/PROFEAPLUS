"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ShieldAlert, Loader2 } from "lucide-react";
import { runEarlyWarningEvaluation } from "@/app/actions/alerts";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface RunEarlyWarningButtonProps {
  courseId?: string;
  label?: string;
}

export function RunEarlyWarningButton({
  courseId,
  label = "Evaluar señales de acompañamiento",
}: RunEarlyWarningButtonProps) {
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
      const result = await runEarlyWarningEvaluation(courseId);
      toast.success(
        `Evaluación completada: ${result.studentsEvaluated} estudiantes analizados (${result.alertsCreated} nuevas, ${result.alertsExisting} activas, ${result.alertsResolved} resueltas).`
      );
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al evaluar señales de alerta");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="evaluación temprana de acompañamiento"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="btn-run-early-warning"
        className="gap-1.5 text-xs bg-card hover:bg-accent border-border text-foreground"
        disabled={running}
        onClick={handleRun}
      >
        {running ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
        ) : (
          <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
        )}
        {running ? "Evaluando..." : label}
      </Button>
    </>
  );
}
