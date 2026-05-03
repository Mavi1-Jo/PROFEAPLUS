"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BarChart3, Loader2 } from "lucide-react";
import { generateWeeklySummary } from "@/app/actions/weekly-summary";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface GenerateWeeklySummaryButtonProps {
  weekStart?: string;
  weekEnd?: string;
  label?: string;
}

export function GenerateWeeklySummaryButton({
  weekStart,
  weekEnd,
  label = "Generar resumen semanal",
}: GenerateWeeklySummaryButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [loading, setLoading] = useState(false);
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

  async function handleGenerate() {
    if (!requireAuth()) return;
    setLoading(true);
    try {
      await generateWeeklySummary(weekStart && weekEnd ? { weekStart, weekEnd } : undefined);
      toast.success("Resumen semanal generado");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al generar resumen");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="resumen semanal con IA"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleGenerate}
        disabled={loading}
        className="gap-2"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <BarChart3 className="w-4 h-4" />
        )}
        {label}
      </Button>
    </>
  );
}
