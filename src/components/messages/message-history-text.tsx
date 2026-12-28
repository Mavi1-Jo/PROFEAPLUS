"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Texto de un mensaje del historial. PROFEA-285: los borradores creados desde alertas
 * y pendientes se revisan aquí, así que debe poder leerse completo y copiarse.
 */
export function MessageHistoryText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Mensaje copiado al portapapeles.");
    } catch {
      toast.error("No se pudo copiar. Selecciona el texto y cópialo manualmente.");
    }
  }

  return (
    <div className="space-y-2">
      <p
        data-testid="message-history-text"
        className={`text-sm text-foreground ${expanded ? "whitespace-pre-line" : "line-clamp-3"}`}
      >
        {text}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Ver menos" : "Ver mensaje completo"}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={handleCopy}>
          <Copy className="w-3.5 h-3.5" /> Copiar
        </Button>
      </div>
    </div>
  );
}
