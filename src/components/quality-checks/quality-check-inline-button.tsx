"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2 } from "lucide-react";
import { runQualityCheckForSource } from "@/app/actions/quality-checks";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface QualityCheckInlineButtonProps {
  sourceType: "message" | "reinforcement" | "resource" | "question" | "report" | "weekly_summary";
  sourceId: string;
  label?: string;
}

export function QualityCheckInlineButton({
  sourceType,
  sourceId,
  label = "Revisar calidad",
}: QualityCheckInlineButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);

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

  async function handleCheck() {
    if (!requireAuth()) return;
    setLoading(true);
    try {
      const result = await runQualityCheckForSource({ sourceType, sourceId });
      toast.success(`Revisión completada: "${result.check?.title}"`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al revisar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="revisar calidad pedagógica"
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-primary"
        disabled={loading}
        onClick={handleCheck}
        title={label}
      >
        {loading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <ShieldCheck className="w-3 h-3" />
        )}
        {label}
      </Button>
    </>
  );
}
