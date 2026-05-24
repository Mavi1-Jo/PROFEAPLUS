"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Save, X, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveTestPrepBlueprint } from "@/app/actions/test-prep";
import type { TestPrepBlueprint } from "@/app/actions/test-prep";

interface TestPrepBlueprintEditorProps {
  documentId: string;
  blueprint: TestPrepBlueprint;
}

export function TestPrepBlueprintEditor({ documentId, blueprint }: TestPrepBlueprintEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(blueprint, null, 2)
  );
  const [jsonError, setJsonError] = useState<string | null>(null);

  function handleOpen() {
    setJsonText(JSON.stringify(blueprint, null, 2));
    setJsonError(null);
    setIsOpen(true);
  }

  function handleCancel() {
    setJsonText(JSON.stringify(blueprint, null, 2));
    setJsonError(null);
    setIsOpen(false);
  }

  function handleSave() {
    setJsonError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setJsonError("JSON inválido. Revisa la sintaxis antes de guardar.");
      return;
    }

    startTransition(async () => {
      const result = await saveTestPrepBlueprint(documentId, parsed);
      if (!result.ok) {
        setJsonError(result.error);
        return;
      }
      toast.success("Estructura guardada correctamente.");
      setIsOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="border-t pt-3">
      {!isOpen ? (
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
          Editar estructura manualmente (sin consumir créditos)
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5" />
              Editar estructura (JSON)
            </p>
            <button
              type="button"
              onClick={handleCancel}
              disabled={isPending}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 px-3 py-2 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Editar directamente el JSON. Guardar no consume créditos. Los cambios reemplazarán la estructura actual.
            </p>
          </div>

          <Textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="font-mono text-xs min-h-[300px] resize-y"
            disabled={isPending}
            spellCheck={false}
          />

          {jsonError && (
            <p className="text-xs text-destructive font-medium">{jsonError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCancel}
              disabled={isPending}
              className="h-8 text-xs"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isPending}
              className="h-8 text-xs"
            >
              <Save className="w-3.5 h-3.5 mr-1" />
              {isPending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
