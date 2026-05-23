"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { updateMonthlyPlanWeek } from "@/app/actions/monthly-planning";
import { DATA_LIMITS } from "@/lib/data-limits";

const LABEL_MAX = 200;

function CharCount({ value, max }: { value: string; max: number }) {
  const pct = value.length / max;
  const color =
    pct > 1
      ? "text-destructive font-medium"
      : pct > 0.9
      ? "text-amber-600"
      : "text-muted-foreground";
  return (
    <span className={`text-[11px] tabular-nums ${color}`}>
      {value.length.toLocaleString("es-CL")}/{max.toLocaleString("es-CL")}
    </span>
  );
}

interface MonthlyPlanWeekEditFormProps {
  weekId: string;
  initialLabel: string | null;
  initialObjectives: string | null;
  initialContent: string | null;
  initialActivities: string | null;
  initialNotes: string | null;
  onSaved: () => void;
  onCancel: () => void;
}

export function MonthlyPlanWeekEditForm({
  weekId,
  initialLabel,
  initialObjectives,
  initialContent,
  initialActivities,
  initialNotes,
  onSaved,
  onCancel,
}: MonthlyPlanWeekEditFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [label, setLabel] = useState(initialLabel ?? "");
  const [objectives, setObjectives] = useState(initialObjectives ?? "");
  const [content, setContent] = useState(initialContent ?? "");
  const [activities, setActivities] = useState(initialActivities ?? "");
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const isOverLimit =
    label.length > LABEL_MAX ||
    objectives.length > DATA_LIMITS.monthlyPlanningWeekField ||
    content.length > DATA_LIMITS.monthlyPlanningWeekField ||
    activities.length > DATA_LIMITS.monthlyPlanningWeekField ||
    notes.length > DATA_LIMITS.monthlyPlanningTeacherNotes;

  function handleSubmit() {
    if (isOverLimit) return;
    setFormError(null);

    startTransition(async () => {
      const result = await updateMonthlyPlanWeek(weekId, {
        week_label: label.trim() || null,
        proposed_objectives: objectives.trim() || null,
        proposed_content: content.trim() || null,
        proposed_activities: activities.trim() || null,
        teacher_notes: notes.trim() || null,
      });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      toast.success("Cambios guardados");
      router.refresh();
      onSaved();
    });
  }

  return (
    <div className="space-y-3">
      {formError && (
        <p className="text-xs text-destructive bg-destructive/10 rounded-md px-3 py-2">
          {formError}
        </p>
      )}

      {/* Nombre */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Nombre de la semana</Label>
          <CharCount value={label} max={LABEL_MAX} />
        </div>
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ej: Introducción a fracciones"
          className="h-8 text-xs"
        />
      </div>

      {/* Objetivos */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Objetivos</Label>
          <CharCount value={objectives} max={DATA_LIMITS.monthlyPlanningWeekField} />
        </div>
        <Textarea
          value={objectives}
          onChange={(e) => setObjectives(e.target.value)}
          placeholder="¿Qué aprenderán los estudiantes esta semana?"
          className="text-xs min-h-[80px] resize-y"
        />
      </div>

      {/* Contenidos */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Contenidos</Label>
          <CharCount value={content} max={DATA_LIMITS.monthlyPlanningWeekField} />
        </div>
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Contenidos, temas o unidades de esta semana"
          className="text-xs min-h-[80px] resize-y"
        />
      </div>

      {/* Actividades */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Actividades sugeridas</Label>
          <CharCount value={activities} max={DATA_LIMITS.monthlyPlanningWeekField} />
        </div>
        <Textarea
          value={activities}
          onChange={(e) => setActivities(e.target.value)}
          placeholder="Actividades, ejercicios o tareas planificadas"
          className="text-xs min-h-[80px] resize-y"
        />
      </div>

      {/* Notas del docente */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Notas del docente</Label>
          <CharCount value={notes} max={DATA_LIMITS.monthlyPlanningTeacherNotes} />
        </div>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Observaciones personales sobre esta semana (opcional)"
          className="text-xs min-h-[60px] resize-y"
        />
      </div>

      {/* Acciones */}
      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={isPending || isOverLimit}
          className="gap-1.5 text-xs h-8"
        >
          {isPending && <Loader2 className="w-3 h-3 animate-spin" />}
          {isPending ? "Guardando..." : "Guardar cambios"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
          className="text-xs h-8"
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
