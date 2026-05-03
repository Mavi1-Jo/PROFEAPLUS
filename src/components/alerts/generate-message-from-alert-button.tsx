"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageCircle, Loader2 } from "lucide-react";
import { generateMessageFromAlert } from "@/app/actions/messages";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface GenerateMessageFromAlertButtonProps {
  alertId: string;
}

export function GenerateMessageFromAlertButton({ alertId }: GenerateMessageFromAlertButtonProps) {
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
      const result = await generateMessageFromAlert(alertId);
      if (result.isExisting) {
        toast.info("Ya existe un borrador para esta alerta. Revísalo en Comunicaciones.");
      } else {
        toast.success("Comunicación generada como borrador. Revísala en Comunicaciones.");
      }
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al generar la comunicación");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="redacción con IA"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs gap-1 text-blue-700 border-blue-300 hover:bg-blue-50"
        disabled={loading}
        onClick={handleGenerate}
      >
        {loading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <MessageCircle className="w-3 h-3" />
        )}
        {loading ? "Generando..." : "Redactar comunicación"}
      </Button>
    </>
  );
}
