"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  Layers,
  Play,
  CheckCircle2,
  Lock,
  Pencil,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  FileQuestion,
} from "lucide-react";
import Link from "next/link";
import { approveMonthlyPlanWeek } from "@/app/actions/monthly-planning";
import type {
  MonthlyPlanWeek,
  MonthlyPlanWeekStatus,
  MonthlyPlanMaterial,
  MonthlyPlanCreditMode,
} from "@/app/actions/monthly-planning";
import { MonthlyPlanWeekEditForm } from "./monthly-plan-week-edit-form";
import { MonthlyPlanGenerateMaterialButton } from "./monthly-plan-generate-material-button";
import { MonthlyPlanMaterialsList } from "./monthly-plan-materials-list";
import { MonthlyPlanWeekStatusActions } from "./monthly-plan-week-status-actions";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';

const WEEK_STATUS_LABELS: Record<MonthlyPlanWeekStatus, string> = {
  proposed: "Propuesta",
  approved: "Aprobada",
  generating: "Generando...",
  generated: "Generada",
  in_use: "En uso",
  completed: "Completada",
  archived: "Archivada",
};

const WEEK_STATUS_COLORS: Record<MonthlyPlanWeekStatus, string> = {
  proposed: "bg-blue-100 text-blue-700",
  approved: "bg-green-100 text-green-700",
  generating: "bg-amber-100 text-amber-700",
  generated: "bg-indigo-100 text-indigo-700",
  in_use: "bg-purple-100 text-purple-700",
  completed: "bg-emerald-100 text-emerald-700",
  archived: "bg-gray-100 text-gray-400",
};

const EDITABLE_STATUSES: MonthlyPlanWeekStatus[] = ["proposed", "approved"];

const LOCKED_NOTICE: Partial<Record<MonthlyPlanWeekStatus, string>> = {
  generating: "Generando materiales — no editable en este momento",
  archived: "Semana archivada — solo lectura",
};

interface MonthlyPlanWeekCardProps {
  week: MonthlyPlanWeek;
  materials: MonthlyPlanMaterial[];
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanWeekCard({ week, materials, planCreditMode }: MonthlyPlanWeekCardProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [isPendingApprove, startApproveTransition] = useTransition();

  const status = week.status as MonthlyPlanWeekStatus;
  const canEdit = EDITABLE_STATUSES.includes(status);
  const canApprove = status === "proposed";
  const isApproved = status === "approved";
  const isGenerating = status === "generating";
  const canGenerateMaterial = status === "approved" || status === "generated";
  
  // En la vista de tarjeta de calendario, los materiales están visibles si hay.
  const hasMaterials = materials.length > 0;
  const showStatusActions = status === "generated" || status === "in_use";
  const lockedNotice = LOCKED_NOTICE[status];

  function handleApprove() {
    startApproveTransition(async () => {
      const result = await approveMonthlyPlanWeek(week.id);
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success("Semana aprobada");
      router.refresh();
    });
  }

  // Objetivo o foco breve (truncado si es muy largo)
  const focusText = week.proposed_objectives 
    ? (week.proposed_objectives.length > 120 ? week.proposed_objectives.substring(0, 120) + '...' : week.proposed_objectives)
    : "Sin objetivo definido.";

  return (
    <div
      className={`flex flex-col border rounded-lg bg-card overflow-hidden h-full ${
        isApproved ? "border-green-200" : ""
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 p-3 bg-muted/10 border-b">
        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-xs font-bold text-foreground tracking-wide">
              Semana {week.week_number}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                WEEK_STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"
              }`}
            >
              {WEEK_STATUS_LABELS[status] ?? status}
            </span>
          </div>
          {week.week_label && !isEditing && (
            <p className="text-sm font-semibold mt-1 leading-snug line-clamp-1">{week.week_label}</p>
          )}
        </div>
      </div>

      {/* Foco Breve & Materiales (Vista Principal) */}
      {!isEditing && (
        <div className="flex-1 p-3 space-y-4">
          {/* Foco/Objetivo breve */}
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              Foco / Objetivo
            </p>
            <p className="text-xs text-foreground leading-relaxed text-pretty">
              {focusText}
            </p>
          </div>

          {/* Materiales Visibles */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              Materiales Generados
            </p>
            {hasMaterials ? (
              <MonthlyPlanMaterialsList materials={materials} planCreditMode={planCreditMode} />
            ) : (
              <div className="bg-muted/30 border border-dashed rounded px-3 py-2 text-center">
                <p className="text-[11px] text-muted-foreground">
                  Aún no hay materiales para esta semana.
                </p>
              </div>
            )}
            
            {isGenerating && (
              <p className="text-[11px] text-amber-700 flex items-center gap-1.5 mt-1">
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                Generando materiales...
              </p>
            )}
          </div>
        </div>
      )}

      {/* Formulario de edición inline */}
      {isEditing && (
        <div className="p-3 flex-1">
          <MonthlyPlanWeekEditForm
            weekId={week.id}
            initialLabel={week.week_label}
            initialObjectives={week.proposed_objectives}
            initialContent={week.proposed_content}
            initialActivities={week.proposed_activities}
            initialNotes={week.teacher_notes}
            onSaved={() => setIsEditing(false)}
            onCancel={() => setIsEditing(false)}
          />
        </div>
      )}

      {/* Expansión de Detalles Largos */}
      {!isEditing && showDetails && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t bg-muted/5">
          {week.proposed_content && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                <Layers className="w-3 h-3" />
                Contenidos
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-background border rounded px-2.5 py-1.5 whitespace-pre-wrap">
                {week.proposed_content}
              </p>
            </div>
          )}
          {week.proposed_activities && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                <Play className="w-3 h-3" />
                Actividades sugeridas
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-background border rounded px-2.5 py-1.5 whitespace-pre-wrap">
                {week.proposed_activities}
              </p>
            </div>
          )}
          {week.teacher_notes && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                Notas del docente
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-background border rounded px-2.5 py-1.5 whitespace-pre-wrap">
                {week.teacher_notes}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Footer Acciones */}
      {!isEditing && (
        <div className="mt-auto border-t p-2 bg-muted/10">
          {/* Fila de Generar / Status */}
          <div className="flex items-center justify-between gap-2 mb-2 px-1">
            {canApprove && (
              <Button
                type="button"
                onClick={handleApprove}
                disabled={isPendingApprove}
                className="w-full gap-1.5 text-xs h-8"
              >
                {isPendingApprove ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Aprobando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Aprobar semana
                  </>
                )}
              </Button>
            )}

            {!canApprove && canGenerateMaterial && (
              <div className="w-full flex justify-center">
                <MonthlyPlanGenerateMaterialButton
                  weekId={week.id}
                  defaultMode={planCreditMode}
                />
              </div>
            )}

            {showStatusActions && !canGenerateMaterial && (
              <div className="w-full flex justify-end">
                <MonthlyPlanWeekStatusActions week={week} />
              </div>
            )}
            {showStatusActions && canGenerateMaterial && (
              <div className="shrink-0 flex items-center">
                <MonthlyPlanWeekStatusActions week={week} />
              </div>
            )}
          </div>

          {/* Fila inferior: Ver detalles y Editar */}
          <div className="flex items-center justify-between pt-2 border-t border-muted-foreground/10 px-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDetails(!showDetails)}
              className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
            >
              {showDetails ? (
                <>
                  <ChevronUp className="w-3 h-3 mr-1" /> Ocultar detalle
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3 mr-1" /> Ver detalle de clases
                </>
              )}
            </Button>

            {canEdit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(true);
                  setShowDetails(false);
                }}
                className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
              >
              </Button>
            )}
          </div>
          
          <div className="flex justify-end pt-1 px-1">
             <Link href={`/app/preparacion-pruebas?from=monthly-plan&planId=${week.plan_id}&weekId=${week.id}`}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[10px] px-2 text-primary hover:text-primary/80"
              >
                <FileQuestion className="w-3 h-3 mr-1" />
                Preparar prueba desde esta semana
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
