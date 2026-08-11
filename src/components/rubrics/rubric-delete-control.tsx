"use client";

import { useState, useRef, useEffect } from "react";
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
import { Trash2, AlertCircle, Loader2 } from "lucide-react";
import { getRubricDeleteEligibility, deleteRubric } from "@/app/actions/rubrics";

type RubricDeleteControlProps = {
  rubricId: string;
  rubricName: string;
};

function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return {
      push: () => {},
      replace: () => {},
      refresh: () => {},
      back: () => {},
      forward: () => {},
      prefetch: () => {},
    };
  }
}

export function RubricDeleteControl({
  rubricId,
  rubricName,
}: RubricDeleteControlProps) {
  const router = useSafeRouter();
  const [canDelete, setCanDelete] = useState(false);
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eligibilityCheckedRef = useRef(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (eligibilityCheckedRef.current) return;
    eligibilityCheckedRef.current = true;

    let isMounted = true;
    getRubricDeleteEligibility(rubricId)
      .then((result) => {
        if (!isMounted) return;
        if (result && result.success && result.canDelete) {
          setCanDelete(true);
        } else {
          setCanDelete(false);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setCanDelete(false);
      });

    return () => {
      isMounted = false;
    };
  }, [rubricId]);

  if (!canDelete) {
    return null;
  }

  const handleDelete = async () => {
    if (isSubmittingRef.current || isPending) return;
    isSubmittingRef.current = true;
    setIsPending(true);
    setError(null);

    try {
      await deleteRubric(rubricId);
      setOpen(false);
      router.push("/app/evaluaciones/rubricas");
      router.refresh();
    } catch {
      setError("No se pudo eliminar el borrador. Inténtalo nuevamente.");
      setIsPending(false);
      isSubmittingRef.current = false;
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(newOpen) => {
        if (isPending) return;
        setOpen(newOpen);
        if (!newOpen) {
          setError(null);
        }
      }}
    >
      <DialogTrigger render={<Button variant="destructive" className="gap-2" />}>
        <Trash2 className="w-4 h-4" />
        Eliminar borrador
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar borrador de rúbrica</DialogTitle>
          <DialogDescription>
            ¿Estás seguro de que deseas eliminar el borrador &quot;{rubricName}&quot;? Esta acción no se puede deshacer.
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
          <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Eliminando...
              </>
            ) : (
              "Eliminar borrador"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
