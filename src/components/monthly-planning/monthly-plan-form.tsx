"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { createMonthlyPlan } from "@/app/actions/monthly-planning";
import type { CreateMonthlyPlanInput, MonthlyPlanCreditMode } from "@/app/actions/monthly-planning";
import { DATA_LIMITS } from "@/lib/data-limits";

interface MonthlyPlanFormProps {
  courses: { id: string; name: string }[];
  onSuccess: () => void;
}

const CREDIT_MODE_OPTIONS: { value: MonthlyPlanCreditMode; label: string; description: string }[] = [
  { value: "ahorro", label: "Ahorro", description: "Respuestas más cortas, menor costo de créditos" },
  { value: "standard", label: "Estándar", description: "Balance óptimo entre detalle y costo" },
  { value: "completo", label: "Completo", description: "Máximo detalle, mayor costo de créditos" },
];

export function MonthlyPlanForm({ courses, onSuccess }: MonthlyPlanFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [monthYear, setMonthYear] = useState("");
  const [weeksCount, setWeeksCount] = useState<4 | 5>(4);
  const [hoursPerWeek, setHoursPerWeek] = useState("");
  const [generalObjective, setGeneralObjective] = useState("");
  const [teachingStyle, setTeachingStyle] = useState("");
  const [inclusiveFocus, setInclusiveFocus] = useState(false);
  const [creditMode, setCreditMode] = useState<MonthlyPlanCreditMode>("standard");
  const [courseId, setCourseId] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);

  function validateClient(): string | null {
    if (!subject.trim()) return "La asignatura es obligatoria.";
    if (!monthYear) return "El mes de planificación es obligatorio.";
    const hoursNum = hoursPerWeek ? parseInt(hoursPerWeek, 10) : null;
    if (hoursNum !== null && (isNaN(hoursNum) || hoursNum < 1 || hoursNum > 20)) {
      return "Las clases/horas por semana deben estar entre 1 y 20.";
    }
    if (generalObjective.length > DATA_LIMITS.monthlyPlanningGeneralObjective) {
      return `El objetivo general no puede superar ${DATA_LIMITS.monthlyPlanningGeneralObjective} caracteres.`;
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

    const hoursNum = hoursPerWeek ? parseInt(hoursPerWeek, 10) : null;

    const input: CreateMonthlyPlanInput = {
      subject: subject.trim(),
      level: level.trim() || null,
      month_year: monthYear,
      weeks_count: weeksCount,
      hours_per_week: hoursNum,
      general_objective: generalObjective.trim() || null,
      teaching_style: teachingStyle.trim() || null,
      inclusive_focus: inclusiveFocus,
      credit_mode: creditMode,
      course_id: courseId || null,
      country: "CL",
    };

    startTransition(async () => {
      const result = await createMonthlyPlan(input);
      if (!result.ok) {
        setClientError(result.error);
        return;
      }
      toast.success("Planificación creada correctamente");
      router.refresh();
      onSuccess();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Asignatura */}
      <div className="space-y-1.5">
        <Label htmlFor="mp-subject" className="text-xs font-medium">
          Asignatura <span className="text-destructive">*</span>
        </Label>
        <Input
          id="mp-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Ej: Matemáticas, Lenguaje, Historia…"
          className="h-9 text-sm"
          required
          disabled={isPending}
        />
      </div>

      {/* Nivel y Curso en fila */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="mp-level" className="text-xs font-medium">
            Nivel / Grado
          </Label>
          <Input
            id="mp-level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            placeholder="Ej: 6° Básico, 2° Medio…"
            className="h-9 text-sm"
            disabled={isPending}
          />
        </div>
        {courses.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="mp-course" className="text-xs font-medium">
              Curso (opcional)
            </Label>
            <select
              id="mp-course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={isPending}
            >
              <option value="">Sin curso específico</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Mes y semanas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="mp-month" className="text-xs font-medium">
            Mes de planificación <span className="text-destructive">*</span>
          </Label>
          <Input
            id="mp-month"
            type="month"
            value={monthYear}
            onChange={(e) => setMonthYear(e.target.value)}
            className="h-9 text-sm"
            required
            disabled={isPending}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Semanas del mes</Label>
          <div className="flex gap-2 pt-0.5">
            {([4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setWeeksCount(n)}
                disabled={isPending}
                className={`flex-1 h-9 rounded-md border text-sm font-medium transition-colors ${
                  weeksCount === n
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background hover:bg-accent text-foreground"
                }`}
              >
                {n} semanas
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Horas/clases por semana */}
      <div className="space-y-1.5">
        <Label htmlFor="mp-hours" className="text-xs font-medium">
          Clases u horas por semana (opcional)
        </Label>
        <Input
          id="mp-hours"
          type="number"
          min={1}
          max={20}
          value={hoursPerWeek}
          onChange={(e) => setHoursPerWeek(e.target.value)}
          placeholder="Ej: 3"
          className="h-9 text-sm"
          disabled={isPending}
        />
      </div>

      {/* Objetivo general */}
      <div className="space-y-1.5">
        <Label htmlFor="mp-objective" className="text-xs font-medium">
          Objetivo general del mes
        </Label>
        <Textarea
          id="mp-objective"
          value={generalObjective}
          onChange={(e) => setGeneralObjective(e.target.value)}
          placeholder="¿Qué quieres que tus estudiantes logren este mes? (opcional)"
          rows={3}
          className="text-sm resize-none"
          disabled={isPending}
          maxLength={DATA_LIMITS.monthlyPlanningGeneralObjective}
        />
        <p className="text-[11px] text-muted-foreground text-right">
          {generalObjective.length}/{DATA_LIMITS.monthlyPlanningGeneralObjective}
        </p>
      </div>

      {/* Estilo de trabajo */}
      <div className="space-y-1.5">
        <Label htmlFor="mp-style" className="text-xs font-medium">
          Estilo de trabajo (opcional)
        </Label>
        <Input
          id="mp-style"
          value={teachingStyle}
          onChange={(e) => setTeachingStyle(e.target.value)}
          placeholder="Ej: trabajo colaborativo, aprendizaje basado en proyectos…"
          className="h-9 text-sm"
          disabled={isPending}
        />
      </div>

      {/* Enfoque inclusivo */}
      <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-input bg-muted/30 px-3 py-2.5 hover:bg-muted/50 transition-colors">
        <input
          type="checkbox"
          checked={inclusiveFocus}
          onChange={(e) => setInclusiveFocus(e.target.checked)}
          disabled={isPending}
          className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
        />
        <div>
          <p className="text-sm font-medium leading-snug">Enfoque inclusivo</p>
          <p className="text-xs text-muted-foreground">
            Considera diversidad de aprendizaje y adecuaciones en el plan generado
          </p>
        </div>
      </label>

      {/* Modo de generación IA */}
      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Modo de generación IA</Label>
        <div className="grid grid-cols-3 gap-2">
          {CREDIT_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCreditMode(opt.value)}
              disabled={isPending}
              title={opt.description}
              className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                creditMode === opt.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background hover:bg-accent text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground">
          {CREDIT_MODE_OPTIONS.find((o) => o.value === creditMode)?.description}
        </p>
      </div>

      {/* Error */}
      {clientError && (
        <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
          {clientError}
        </p>
      )}

      {/* Footer */}
      <div className="flex gap-2 pt-1">
        <Button type="submit" disabled={isPending} className="gap-2">
          {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          Crear planificación
        </Button>
      </div>
    </form>
  );
}
