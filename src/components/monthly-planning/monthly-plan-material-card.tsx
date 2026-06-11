"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Copy,
  CheckCircle2,
  Archive,
  Loader2,
  Wand2,
} from "lucide-react";
import { setMonthlyPlanMaterialStatus } from "@/app/actions/monthly-planning";
import type { MonthlyPlanMaterial, MonthlyPlanMaterialType, MonthlyPlanCreditMode } from "@/app/actions/monthly-planning";
import { MonthlyPlanAdjustMaterialForm } from "./monthly-plan-adjust-material-form";
import { cn } from "@/lib/utils";

const MATERIAL_TYPE_LABELS: Record<MonthlyPlanMaterialType, string> = {
  week_plan: "Plan de clase",
  objectives: "Objetivos",
  activities: "Actividades",
  printable_resource: "Recurso imprimible",
  presentation: "Presentación",
  guide: "Guía",
  test: "Evaluación",
  answer_key: "Pauta de respuestas",
  rubric: "Rúbrica",
  reinforcement: "Refuerzo",
  teacher_checklist: "Lista de cotejo",
  parent_message: "Mensaje apoderados",
  differentiated: "Diferenciado",
  visual_brief: "Resumen visual",
  other: "Otro",
};

const MATERIAL_TYPE_COLORS: Partial<Record<MonthlyPlanMaterialType, string>> = {
  week_plan: "bg-blue-100 text-blue-700",
  guide: "bg-indigo-100 text-indigo-700",
  test: "bg-red-100 text-red-700",
  teacher_checklist: "bg-amber-100 text-amber-700",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  approved: "Aprobado",
  archived: "Archivado",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  approved: "bg-green-100 text-green-700",
  archived: "bg-gray-100 text-gray-400",
};

interface MonthlyPlanMaterialCardProps {
  material: MonthlyPlanMaterial;
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanMaterialCard({ material, planCreditMode }: MonthlyPlanMaterialCardProps) {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const status = material.status;
  const isArchived = status === "archived";
  const isDraft = status === "draft";

  const typeLabel = MATERIAL_TYPE_LABELS[material.material_type] ?? material.material_type;
  const typeColor = MATERIAL_TYPE_COLORS[material.material_type] ?? "bg-gray-100 text-gray-600";
  const statusLabel = STATUS_LABELS[status] ?? status;
  const statusColor = STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600";

  const date = new Date(material.created_at).toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  function handleCopy() {
    if (!material.content_text) return;
    navigator.clipboard
      .writeText(material.content_text)
      .then(() => toast.success("Material copiado"))
      .catch(() =>
        toast.error("No pudimos copiar el material. Selecciónalo manualmente.")
      );
  }

  function handleSetStatus(newStatus: "approved" | "archived") {
    startTransition(async () => {
      const result = await setMonthlyPlanMaterialStatus(material.id, newStatus);
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success(newStatus === "approved" ? "Material aprobado" : "Material archivado");
      router.refresh();
    });
  }

  return (
    <div
      className={cn(
        "border rounded-md bg-card overflow-hidden",
        isArchived && "opacity-60 border-dashed"
      )}
    >
      {/* Header */}
      <div className="flex items-start gap-2 p-2.5">
        <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium leading-tight min-w-0 flex-1">
              {material.title ?? typeLabel}
            </span>
            <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${typeColor}`}
              >
                {typeLabel}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${statusColor}`}
              >
                {statusLabel}
              </span>
            </div>
          </div>

          {/* Preview cuando no está expandido */}
          {!isExpanded && material.content_text && (
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {material.content_text.slice(0, 160)}
              {material.content_text.length > 160 ? "…" : ""}
            </p>
          )}

          <p className="text-[10px] text-muted-foreground">{date}</p>
        </div>
      </div>

      {/* Contenido completo expandido */}
      {isExpanded && material.content_text && (
        <div className="px-3 pb-3 border-t pt-2.5">
          <div className="text-xs text-foreground leading-relaxed whitespace-pre-wrap bg-muted/20 rounded p-2.5 max-h-80 overflow-y-auto">
            {material.content_text}
          </div>
        </div>
      )}

      {/* Acciones */}
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2.5 pt-0.5">
        {material.content_text && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsExpanded(!isExpanded)}
            className="gap-1 text-xs h-7 px-2.5"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3 h-3" />
                Ocultar
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" />
                Ver completo
              </>
            )}
          </Button>
        )}

        {material.content_text && (
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            disabled={isPending}
            className="gap-1 text-xs h-7 px-2.5"
          >
            <Copy className="w-3 h-3" />
            Copiar texto
          </Button>
        )}

        {isDraft && (
          <Button
            type="button"
            onClick={() => handleSetStatus("approved")}
            disabled={isPending}
            className="gap-1 text-xs h-7 px-2.5"
          >
            {isPending ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                Aprobando...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3 h-3" />
                Aprobar material
              </>
            )}
          </Button>
        )}

        {!isArchived && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAdjustOpen((v) => !v)}
            disabled={isPending}
            className="gap-1 text-xs h-7 px-2.5"
          >
            <Wand2 className="w-3 h-3" />
            Ajustar con IA
          </Button>
        )}

        {!isArchived && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleSetStatus("archived")}
            disabled={isPending}
            className="gap-1 text-xs h-7 px-2.5 text-muted-foreground hover:text-destructive"
          >
            {isPending ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                Archivando...
              </>
            ) : (
              <>
                <Archive className="w-3 h-3" />
                Archivar
              </>
            )}
          </Button>
        )}
      </div>

      {isAdjustOpen && !isArchived && (
        <div className="px-2.5 pb-2.5">
          <MonthlyPlanAdjustMaterialForm
            materialId={material.id}
            defaultMode={planCreditMode}
            onClose={() => setIsAdjustOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
