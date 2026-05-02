"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ListTodo, Loader2 } from "lucide-react";
import { runTaskEngineFromAlerts } from "@/app/actions/tasks";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";

interface RunTaskEngineButtonProps {
  evaluationId?: string;
  courseId?: string;
  label?: string;
}

export function RunTaskEngineButton({
  evaluationId,
  courseId,
  label = "Generar pendientes",
}: RunTaskEngineButtonProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [running, setRunning] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  async function handleRun() {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return;
    }
    setRunning(true);
    try {
      const result = await runTaskEngineFromAlerts(
        evaluationId || courseId ? { evaluationId, courseId } : undefined
      );
      toast.success(
        `Pendientes generados: ${result.tasksCreated} nuevas, ${result.tasksExisting} existentes (${result.alertsScanned} alertas escaneadas)`
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al generar pendientes");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generación de pendientes con IA"
      />
      <Button
        size="sm"
        variant="outline"
        className="gap-1.5 text-xs"
        disabled={running}
        onClick={handleRun}
      >
        {running ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <ListTodo className="w-3.5 h-3.5" />
        )}
        {running ? "Generando..." : label}
      </Button>
    </>
  );
}
