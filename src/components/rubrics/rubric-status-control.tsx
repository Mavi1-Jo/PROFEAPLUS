"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Archive, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { changeRubricStatus } from "@/app/actions/rubrics";

const TRANSITIONS = {
  draft: {
    target: "active",
    label: "Activar",
    confirm: "Sí, activar",
    Icon: CheckCircle2,
    title: "Activar rúbrica",
    warning: "Una rúbrica activa no vuelve a borrador ni se puede eliminar; después solo podrás archivarla.",
  },
  active: {
    target: "archived",
    label: "Archivar",
    confirm: "Sí, archivar",
    Icon: Archive,
    title: "Archivar rúbrica",
    warning: "Una rúbrica archivada no se puede editar, reactivar ni usar en nuevas evaluaciones.",
  },
} as const;

// Algunas pruebas renderizan la página sin el enrutador de Next.
function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return { refresh: () => {} };
  }
}

export function RubricStatusControl({ rubricId, rubricName, status }: { rubricId: string; rubricName: string; status: string }) {
  const router = useSafeRouter();
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status !== "draft" && status !== "active") return null;
  const { target, label, confirm, Icon, title, warning } = TRANSITIONS[status];

  const handleConfirm = async () => {
    setIsPending(true);
    setError(null);
    try {
      const result = await changeRubricStatus(rubricId, target);
      if (result.success) {
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch {
      setError("No pudimos cambiar el estado. Inténtalo nuevamente.");
    }
    setIsPending(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger render={<Button variant="outline" className="gap-2" />}>
        <Icon className="w-4 h-4" />
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            &quot;{rubricName}&quot;. {warning}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={isPending} />}>Cancelar</DialogClose>
          <Button onClick={handleConfirm} disabled={isPending}>
            {isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
