"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useTransition } from "react";
import { Wand2, Loader2 } from "lucide-react";
import { createManualTestPrepBlueprint } from "@/app/actions/test-prep";
import { toast } from "sonner";

interface TestPrepManualBlueprintButtonProps {
  documentId: string;
}

export function TestPrepManualBlueprintButton({
  documentId,
}: TestPrepManualBlueprintButtonProps) {
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const result = await createManualTestPrepBlueprint(documentId);
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success("Estructura creada. Puedes editarla antes de generar las preguntas.");
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {isPending ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        <Wand2 className="w-4 h-4 shrink-0" />
      )}
      {isPending ? "Creando estructura…" : "Crear estructura manual"}
      {!isPending && (
        <span className="text-xs text-muted-foreground font-normal">· Guardado manual</span>
      )}
    </button>
  );
}
