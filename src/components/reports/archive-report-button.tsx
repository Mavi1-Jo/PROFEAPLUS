"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import { Archive, AlertCircle, Loader2 } from "lucide-react";
import { archivePedagogicalReport } from "@/app/actions/reports-persistence";

export function ArchiveReportButton({ reportId }: { reportId: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleArchive = async () => {
    setIsPending(true);
    setError(null);
    try {
      const result = await archivePedagogicalReport(reportId);
      if (!result.ok) {
        setError(result.error.message || "Ocurrió un error al archivar el informe.");
        setIsPending(false);
        return;
      }
      
      // On success, close dialog, navigate to list and refresh
      setOpen(false);
      router.push("/app/informes");
      router.refresh();
    } catch {
      setError("Ocurrió un error inesperado al archivar el informe.");
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(newOpen) => {
      if (isPending) return;
      setOpen(newOpen);
      if (!newOpen) setError(null);
    }}>
      <DialogTrigger render={<Button variant="outline" className="gap-2 text-muted-foreground hover:text-foreground" />}>
        <Archive className="w-4 h-4" />
        Archivar informe
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archivar informe</DialogTitle>
          <DialogDescription>
            ¿Estás seguro de que deseas archivar este informe?
            El informe seguirá disponible para lectura en tu historial, pero ya no podrás editarlo.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={isPending} />}>
            Cancelar
          </DialogClose>
          <Button variant="default" onClick={handleArchive} disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Archivando...
              </>
            ) : (
              "Archivar informe"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
