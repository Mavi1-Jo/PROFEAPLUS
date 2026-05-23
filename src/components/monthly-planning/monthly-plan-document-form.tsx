"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Save } from "lucide-react";
import { saveMonthlyPlanDocument } from "@/app/actions/monthly-planning";
import type { MonthlyPlanDocumentType, SaveMonthlyPlanDocumentInput } from "@/app/actions/monthly-planning";
import { DATA_LIMITS } from "@/lib/data-limits";

const DOCUMENT_TYPE_OPTIONS: { value: MonthlyPlanDocumentType; label: string }[] = [
  { value: "oa_curriculum", label: "OA / Currículum" },
  { value: "temario", label: "Temario" },
  { value: "pauta_utp", label: "Pauta UTP" },
  { value: "planificacion", label: "Planificación institucional" },
  { value: "programa", label: "Programa de estudio" },
  { value: "otro", label: "Otro documento" },
];

interface MonthlyPlanDocumentFormProps {
  planId: string;
}

export function MonthlyPlanDocumentForm({ planId }: MonthlyPlanDocumentFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [documentName, setDocumentName] = useState("");
  const [documentType, setDocumentType] = useState<MonthlyPlanDocumentType>("otro");
  const [contentText, setContentText] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);

  function validateClient(): string | null {
    if (!documentName.trim()) return "El nombre del documento es obligatorio.";
    if (!contentText.trim()) return "El contenido del documento es obligatorio.";
    if (contentText.length > DATA_LIMITS.monthlyPlanningDocumentText) {
      return `El texto no puede superar ${DATA_LIMITS.monthlyPlanningDocumentText.toLocaleString("es-CL")} caracteres.`;
    }
    return null;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setClientError(null);

    const validationError = validateClient();
    if (validationError) {
      setClientError(validationError);
      return;
    }

    const input: SaveMonthlyPlanDocumentInput = {
      plan_id: planId,
      document_name: documentName.trim(),
      document_type: documentType,
      content_text: contentText.trim(),
    };

    startTransition(async () => {
      const result = await saveMonthlyPlanDocument(input);
      if (!result.ok) {
        setClientError(result.error);
        return;
      }
      toast.success("Documento guardado correctamente");
      setDocumentName("");
      setDocumentType("otro");
      setContentText("");
      router.refresh();
    });
  }

  const charCount = contentText.length;
  const charLimit = DATA_LIMITS.monthlyPlanningDocumentText;
  const isNearLimit = charCount > charLimit * 0.9;
  const isOverLimit = charCount > charLimit;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Nombre del documento */}
        <div className="space-y-1.5">
          <Label htmlFor="doc-name" className="text-xs font-medium">
            Nombre del documento <span className="text-destructive">*</span>
          </Label>
          <Input
            id="doc-name"
            value={documentName}
            onChange={(e) => setDocumentName(e.target.value)}
            placeholder="Ej: Temario Matemáticas junio"
            className="h-9 text-sm"
            disabled={isPending}
            required
          />
        </div>

        {/* Tipo de documento */}
        <div className="space-y-1.5">
          <Label htmlFor="doc-type" className="text-xs font-medium">
            Tipo de documento
          </Label>
          <select
            id="doc-type"
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value as MonthlyPlanDocumentType)}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            disabled={isPending}
          >
            {DOCUMENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Contenido del documento */}
      <div className="space-y-1.5">
        <Label htmlFor="doc-content" className="text-xs font-medium">
          Contenido del documento <span className="text-destructive">*</span>
        </Label>
        <Textarea
          id="doc-content"
          value={contentText}
          onChange={(e) => setContentText(e.target.value)}
          placeholder="Pega aquí el temario, OA, pauta UTP, programa o documento que quieras usar como base para la planificación mensual."
          rows={8}
          className="text-sm resize-y"
          disabled={isPending}
        />
        <div className="flex justify-between items-center">
          <p className="text-[11px] text-muted-foreground">
            Profe A+ usará este texto como referencia para proponer el mapa semanal.
          </p>
          <p
            className={`text-[11px] font-medium ${
              isOverLimit
                ? "text-destructive"
                : isNearLimit
                ? "text-amber-600"
                : "text-muted-foreground"
            }`}
          >
            {charCount.toLocaleString("es-CL")} / {charLimit.toLocaleString("es-CL")}
          </p>
        </div>
      </div>

      {/* Error */}
      {clientError && (
        <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
          {clientError}
        </p>
      )}

      <Button type="submit" disabled={isPending || isOverLimit} className="gap-2">
        {isPending ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Save className="w-4 h-4" />
        )}
        Guardar documento
      </Button>
    </form>
  );
}
