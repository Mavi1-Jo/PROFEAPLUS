"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PenLine, Loader2 } from "lucide-react";
import { createManualTestPrepQuestions } from "@/app/actions/test-prep";

interface TestPrepManualQuestionsButtonProps {
  documentId: string;
  hasExistingQuestions: boolean;
}

export function TestPrepManualQuestionsButton({
  documentId,
  hasExistingQuestions,
}: TestPrepManualQuestionsButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    setError(null);
    setShowConfirm(true);
  }

  function handleCancel() {
    setShowConfirm(false);
  }

  function handleConfirm() {
    setShowConfirm(false);
    startTransition(async () => {
      const result = await createManualTestPrepQuestions(documentId, {
        replaceExisting: hasExistingQuestions,
      });
      if (result.ok) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  if (showConfirm) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
        <p className="text-sm font-medium text-foreground">
          {hasExistingQuestions
            ? "¿Reemplazar preguntas existentes?"
            : "Crear preguntas manuales de prueba"}
        </p>
        <p className="text-xs text-muted-foreground">
          Profe A+ creará preguntas base editables desde la estructura del
          material. No usará IA y no descontará créditos.
          {hasExistingQuestions
            ? " Las preguntas actuales serán eliminadas."
            : ""}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <PenLine className="w-3.5 h-3.5" />
            {hasExistingQuestions ? "Sí, reemplazar" : "Crear preguntas base"}
          </button>
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex items-center text-xs font-medium px-3 py-1.5 rounded-lg border hover:bg-muted/50 transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground border border-dashed rounded-lg px-3 py-2 hover:border-primary/50 hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isPending ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <PenLine className="w-3.5 h-3.5" />
        )}
        {isPending
          ? "Creando preguntas…"
          : "Crear preguntas manuales de prueba · No consume créditos"}
      </button>
    </div>
  );
}
