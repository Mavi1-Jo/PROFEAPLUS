"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageCircle, Loader2 } from "lucide-react";
import { generateMessageFromAlert } from "@/app/actions/messages";

interface GenerateMessageFromAlertButtonProps {
  alertId: string;
}

export function GenerateMessageFromAlertButton({ alertId }: GenerateMessageFromAlertButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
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
      toast.error(err instanceof Error ? err.message : "Error al generar la comunicación");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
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
  );
}
