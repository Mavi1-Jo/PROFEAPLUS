"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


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
} from "lucide-react";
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

const WEEK_STATUS_LABELS: Record<MonthlyPlanWeekStatus, string> = {
  proposed: "Propuesta",
  approved: "Aprobada",
  generating: "Generando materiales",
  generated: "Materiales generados",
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
  completed: "bg-green-100 text-green-700",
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
  const [isPendingApprove, startApproveTransition] = useTransition();

  const status = week.status as MonthlyPlanWeekStatus;
  const canEdit = EDITABLE_STATUSES.includes(status);
  const canApprove = status === "proposed";
  const isApproved = status === "approved";
  const isGenerating = status === "generating";
  const canGenerateMaterial = status === "approved" || status === "generated";
  const showMaterials =
    !["proposed", "generating", "archived"].includes(status) && materials.length > 0;
  const showStatusActions = status === "generated" || status === "in_use";
  const lockedNotice = LOCKED_NOTICE[status];
  const showFooter = !isEditing && (isApproved || lockedNotice || canApprove || showStatusActions);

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

  return (
    <div
      className={`border rounded-lg bg-card overflow-hidden ${
        isApproved ? "border-green-200" : ""
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
              Semana {week.week_number}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                WEEK_STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"
              }`}
            >
              {WEEK_STATUS_LABELS[status] ?? status}
            </span>
          </div>
          {week.week_label && !isEditing && (
            <p className="text-sm font-semibold mt-0.5 leading-snug">{week.week_label}</p>
          )}
        </div>

        {canEdit && !isEditing && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsEditing(true)}
            className="shrink-0 gap-1 text-xs h-7 px-2.5"
          >
            <Pencil className="w-3 h-3" />
            Editar
          </Button>
        )}
      </div>

      {/* Formulario de edición inline */}
      {isEditing && (
        <div className="px-4 pb-4 border-t pt-3">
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

      {/* Vista de campos propuestos */}
      {!isEditing && (
        <div className="px-4 pb-3 space-y-2.5">
          {week.proposed_objectives && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                <BookOpen className="w-3 h-3" />
                Objetivos
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                {week.proposed_objectives}
              </p>
            </div>
          )}
          {week.proposed_content && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 uppercase tracking-wide">
                <Layers className="w-3 h-3" />
                Contenidos
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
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
              <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                {week.proposed_activities}
              </p>
            </div>
          )}
          {week.teacher_notes && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                Notas del docente
              </p>
              <p className="text-xs text-foreground leading-relaxed bg-muted/30 rounded px-2.5 py-1.5">
                {week.teacher_notes}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Sección de materiales */}
      {!isEditing && (
        <div className="px-4 pb-4 border-t pt-3 space-y-3">
          {status === "proposed" && (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 shrink-0" />
              Aprueba esta semana para poder generar materiales con IA.
            </p>
          )}

          {isGenerating && (
            <p className="text-xs text-amber-700 flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              Generando materiales...
            </p>
          )}

          {/* Botón de generar: solo en approved/generated */}
          {canGenerateMaterial && (
            <MonthlyPlanGenerateMaterialButton
              weekId={week.id}
              defaultMode={planCreditMode}
            />
          )}

          {/* Lista de materiales: en cualquier estado activo que tenga materiales */}
          {showMaterials && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Materiales ({materials.length})
              </p>
              <MonthlyPlanMaterialsList materials={materials} planCreditMode={planCreditMode} />
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      {showFooter && (
        <div className="px-4 py-3 border-t flex items-center justify-between gap-3 bg-muted/10 flex-wrap">
          <div>
            {isApproved && (
              <p className="text-xs text-green-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Semana aprobada por el docente
              </p>
            )}
            {lockedNotice && (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0" />
                {lockedNotice}
              </p>
            )}
            {status === "completed" && (
              <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Semana completada
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {canApprove && (
              <Button
                type="button"
                onClick={handleApprove}
                disabled={isPendingApprove}
                className="shrink-0 gap-1.5 text-xs h-8"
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

            {showStatusActions && <MonthlyPlanWeekStatusActions week={week} />}
          </div>
        </div>
      )}
    </div>
  );
}
