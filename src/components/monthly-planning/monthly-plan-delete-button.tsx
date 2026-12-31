"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteMonthlyPlan } from "@/app/actions/monthly-planning";
import { Button } from "@/components/ui/button";

// PROFEA-173: la acción de eliminar existía y ninguna pantalla la ofrecía.
export function MonthlyPlanDeleteButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteMonthlyPlan(planId);
      if (result.ok) {
        toast.success("Planificación eliminada.");
        router.push("/app/planificacion-mensual");
      } else {
        toast.error(result.error);
        setConfirming(false);
      }
    });
  }

  if (!confirming) {
    return (
      <Button size="sm" variant="ghost" className="h-8 gap-1 text-muted-foreground" onClick={() => setConfirming(true)}>
        <Trash2 className="w-4 h-4" />
        Eliminar planificación
      </Button>
    );
  }

  return (
    <div role="alertdialog" aria-label="Confirmar eliminación" className="w-full rounded-lg border border-destructive/40 bg-destructive/5 p-3 space-y-2">
      <p className="text-sm font-medium">¿Eliminar esta planificación permanentemente?</p>
      <p className="text-xs text-muted-foreground">
        Se eliminarán sus semanas, documentos y materiales. Las pruebas preparadas a partir de ella se conservan. Esta acción no se puede deshacer.
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={isPending}>
          Cancelar
        </Button>
        <Button size="sm" variant="destructive" onClick={handleDelete} disabled={isPending}>
          {isPending ? "Eliminando..." : "Sí, eliminar"}
        </Button>
      </div>
    </div>
  );
}
