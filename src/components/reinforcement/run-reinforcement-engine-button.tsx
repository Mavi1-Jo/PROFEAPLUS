"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, Radar } from "lucide-react";
import { runDeterministicReinforcementEngine } from "@/app/actions/reinforcement-engine";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

export function RunReinforcementEngineButton() {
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
      const result = await runDeterministicReinforcementEngine();
      if (result.created === 0 && result.skipped === 0) {
        toast.info("Sin nuevas señales de bajo logro detectadas en las últimas evaluaciones.");
      } else {
        toast.success(
          `Se detectaron ${result.created} sugerencia(s) nueva(s) y se omitieron ${result.skipped} ya existente(s).`
        );
      }
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al ejecutar el motor de apoyos.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="detección automática de apoyos"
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
          <Radar className="w-3.5 h-3.5" />
        )}
        Detectar apoyos sugeridos
      </Button>
    </>
  );
}
