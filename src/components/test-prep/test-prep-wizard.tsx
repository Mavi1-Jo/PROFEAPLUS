"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FileQuestion,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  ListChecks,
  CheckCircle2,
} from "lucide-react";
import { createTestPrepDocument } from "@/app/actions/test-prep";
import type {
  TestPrepCreationContext,
  TestPrepDifficulty,
  TestPrepCreditMode,
} from "@/app/actions/test-prep";
import { QUESTION_TYPE_LABELS, DIFFICULTY_LABELS } from "./test-prep-status-badge";
import { AI_MODES_UI } from "@/lib/ai-modes";
import { CurriculumOaPicker } from "@/components/curriculum/curriculum-oa-picker";



const QUESTION_TYPE_KEYS = [
  "alternatives",
  "true_false",
  "matching",
  "fill_blank",
  "short_answer",
  "long_answer",
  "problem_solving",
  "calculation",
  "reading_comprehension",
  "case_analysis",
  "mixed",
] as const;

const ASSESSMENT_TYPE_LABELS: Record<string, string> = {
  test: "Prueba",
  quiz: "Control corto",
  rubric: "Rúbrica",
  exam: "Examen",
  homework: "Tarea",
  project: "Proyecto",
  oral: "Evaluación oral",
  other: "Evaluación",
};

type WizardStep = 1 | 2 | 3 | 4;

interface TestPrepWizardProps {
  context: TestPrepCreationContext;
  initialPlanId?: string;
  initialWeekId?: string;
}

export function TestPrepWizard({ context, initialPlanId, initialWeekId }: TestPrepWizardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [step, setStep] = useState<WizardStep>(1);
  const [isPending, startTransition] = useTransition();
  const [clientError, setClientError] = useState<string | null>(null);

  const initialPlan = initialPlanId ? context.monthlyPlans.find(p => p.id === initialPlanId) : null;
  const initialWeek = initialWeekId ? context.monthlyPlanWeeks.find(w => w.id === initialWeekId) : null;

  // Step 1 — Source
  const [sourceType, setSourceType] = useState<"manual" | "monthly_plan" | "reinforcement" | "evaluation">(initialPlan ? "monthly_plan" : "manual");
  const [sourcePlanId, setSourcePlanId] = useState(initialPlan?.id || "");
  const [sourceWeekIds, setSourceWeekIds] = useState<string[]>(initialWeek?.id ? [initialWeek.id] : []);
  const [sourceReinforcementId, setSourceReinforcementId] = useState("");
  const [sourceEvaluationId, setSourceEvaluationId] = useState("");

  // Step 2 — Course & subject
  const [courseId, setCourseId] = useState(initialPlan?.course_id || "");
  const [subject, setSubject] = useState(initialPlan?.subject || "");
  const [level, setLevel] = useState(initialPlan?.level || "");
  const [title, setTitle] = useState(initialWeek?.week_label ? `Preparación: ${initialWeek.week_label}` : "");

  // Step 3 — Contents & questions
  const [contentsText, setContentsText] = useState(initialWeek?.proposed_content || "");
  const [objectiveText, setObjectiveText] = useState(initialWeek?.proposed_objectives || "");
  const [questionTypes, setQuestionTypes] = useState<string[]>(["alternatives"]);
  const [difficulty, setDifficulty] = useState<TestPrepDifficulty>("mixed");
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [totalQuestions, setTotalQuestions] = useState("");
  const [totalPoints, setTotalPoints] = useState("");
  const [creditMode, setCreditMode] = useState<TestPrepCreditMode>("standard");

  function requireAuth(): boolean {
    if (isAuthLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  const filteredPlans = context.monthlyPlans;
  const selectedPlan = filteredPlans.find((p) => p.id === sourcePlanId) ?? null;
  const availableWeeks = selectedPlan
    ? context.monthlyPlanWeeks.filter((w) => w.plan_id === sourcePlanId)
    : [];

  function handleCourseChange(id: string) {
    setCourseId(id);
    const course = context.courses.find((c) => c.id === id);
    if (course?.level && !level) setLevel(course.level ?? "");
  }

  function handlePlanChange(id: string) {
    setSourcePlanId(id);
    setSourceWeekIds([]);
    if (!id) return;
    const plan = context.monthlyPlans.find((p) => p.id === id);
    if (plan) {
      if (!subject) setSubject(plan.subject);
      if (!level && plan.level) setLevel(plan.level);
      if (!courseId && plan.course_id) setCourseId(plan.course_id);
    }
  }

  function handleReinforcementChange(id: string) {
    setSourceReinforcementId(id);
    if (!id) return;
    const reinf = (context.reinforcements ?? []).find((r) => r.id === id);
    if (reinf) {
      if (!title) setTitle(`Preparación: ${reinf.title}`);
      if (!subject && reinf.subject) setSubject(reinf.subject);
      if (!level && reinf.level) setLevel(reinf.level);
      if (!courseId && reinf.course_id) setCourseId(reinf.course_id);
      if (reinf.learning_objective && !objectiveText) setObjectiveText(reinf.learning_objective);
      if (reinf.summary && !contentsText) setContentsText(reinf.summary);
    }
  }

  function handleEvaluationChange(id: string) {
    setSourceEvaluationId(id);
    if (!id) return;
    const ev = (context.evaluations ?? []).find((e) => e.id === id);
    if (ev) {
      if (!title) setTitle(`Preparación: ${ev.title}`);
      if (!subject && ev.subject) setSubject(ev.subject);
      if (!courseId && ev.course_id) setCourseId(ev.course_id);
    }
  }

  function toggleWeek(weekId: string) {
    setSourceWeekIds((prev) => {
      if (prev.includes(weekId)) return prev.filter((id) => id !== weekId);
      if (prev.length >= 6) {
        toast.warning("Puedes seleccionar hasta 6 semanas.");
        return prev;
      }
      return [...prev, weekId];
    });
  }

  function toggleQuestionType(type: string) {
    setQuestionTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  }

  function validateStep1(): string | null {
    if (sourceType === "monthly_plan") {
      if (!sourcePlanId) return "Selecciona una planificación mensual.";
      if (sourceWeekIds.length === 0) return "Selecciona al menos una semana.";
    } else if (sourceType === "reinforcement") {
      if (!sourceReinforcementId) return "Selecciona una sugerencia de reforzamiento.";
    } else if (sourceType === "evaluation") {
      if (!sourceEvaluationId) return "Selecciona una evaluación existente.";
    }
    return null;
  }

  function validateStep2(): string | null {
    if (!subject.trim()) return "La asignatura es obligatoria.";
    if (subject.trim().length < 2) return "La asignatura debe tener al menos 2 caracteres.";
    if (!title.trim()) return "El título es obligatorio.";
    if (title.trim().length < 3) return "El título debe tener al menos 3 caracteres.";
    if (title.trim().length > 160) return "El título no puede superar 160 caracteres.";
    return null;
  }

  function validateStep3(): string | null {
    if (questionTypes.length === 0) return "Selecciona al menos un tipo de pregunta.";
    const qNum = totalQuestions ? parseInt(totalQuestions, 10) : null;
    if (qNum !== null && (isNaN(qNum) || qNum < 1 || qNum > 80)) {
      return "El número de preguntas debe estar entre 1 y 80.";
    }
    const pNum = totalPoints ? parseInt(totalPoints, 10) : null;
    if (pNum !== null && (isNaN(pNum) || pNum < 1 || pNum > 200)) {
      return "El puntaje total debe estar entre 1 y 200.";
    }
    if (contentsText.length > 6000) return "Los contenidos no pueden superar 6000 caracteres.";
    if (objectiveText.length > 2000) return "El objetivo no puede superar 2000 caracteres.";
    return null;
  }

  function goNext() {
    setClientError(null);
    if (!requireAuth()) return;

    if (step === 1) {
      const err = validateStep1();
      if (err) { setClientError(err); return; }
    } else if (step === 2) {
      const err = validateStep2();
      if (err) { setClientError(err); return; }
    } else if (step === 3) {
      const err = validateStep3();
      if (err) { setClientError(err); return; }
    }

    setStep((s) => Math.min(s + 1, 4) as WizardStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setClientError(null);
    setStep((s) => Math.max(s - 1, 1) as WizardStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSubmit() {
    setClientError(null);
    if (!requireAuth()) return;

    const s1err = validateStep1();
    if (s1err) { setClientError(s1err); setStep(1); return; }
    const s2err = validateStep2();
    if (s2err) { setClientError(s2err); setStep(2); return; }
    const s3err = validateStep3();
    if (s3err) { setClientError(s3err); setStep(3); return; }

    const qNum = totalQuestions ? parseInt(totalQuestions, 10) : null;
    const pNum = totalPoints ? parseInt(totalPoints, 10) : null;

    startTransition(async () => {
      const result = await createTestPrepDocument({
        title: title.trim(),
        subject: subject.trim(),
        level: level.trim() || null,
        course_id: courseId || null,
        source_type: sourceType,
        source_plan_id: sourceType === "monthly_plan" ? sourcePlanId : null,
        source_week_ids: sourceType === "monthly_plan" ? sourceWeekIds : [],
        source_reinforcement_id: sourceType === "reinforcement" ? sourceReinforcementId : null,
        source_evaluation_id: sourceType === "evaluation" ? sourceEvaluationId : null,
        contents_text: contentsText.trim() || null,
        objective_text: objectiveText.trim() || null,
        question_types: questionTypes,
        difficulty,
        include_answers: includeAnswers,
        total_questions: qNum,
        total_points: pNum,
        credit_mode: creditMode,
      });

      if (!result.ok) {
        setClientError(result.error);
        return;
      }

      toast.success("Material creado correctamente.");
      router.push(`/app/preparacion-pruebas/${result.data.id}`);
    });
  }

  const STEP_LABELS = [
    "Fuente",
    "Curso y asignatura",
    "Contenidos y preguntas",
    "Revisión",
  ];

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="crear materiales de preparación de pruebas"
      />

      <div id="test-prep-wizard" className="border rounded-xl bg-card shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <FileQuestion className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Nuevo material de preparación</h2>
              <p className="text-xs text-muted-foreground">
                Paso {step} de 4 — {STEP_LABELS[step - 1]}
              </p>
            </div>
          </div>

          {initialPlan && (
            <div className="mt-3 bg-primary/10 border border-primary/20 rounded-md p-2 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
              <p className="text-xs text-primary font-medium">
                {initialWeek ? `Origen: ${initialWeek.week_label || 'Semana seleccionada'}` : "Usando contexto de la planificación mensual."}
              </p>
            </div>
          )}

          {/* Stepper */}
          <div className="flex items-center gap-1.5 mt-3 flex-wrap">
            {STEP_LABELS.map((label, i) => {
              const num = i + 1;
              const isDone = step > num;
              const isCurrent = step === num;
              return (
                <div key={num} className="flex items-center gap-1.5">
                  <div className={`flex items-center gap-1 text-xs font-medium ${isCurrent ? "text-primary" : isDone ? "text-primary/70" : "text-muted-foreground"}`}>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${isCurrent ? "bg-primary text-primary-foreground" : isDone ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
                      {isDone ? "✓" : num}
                    </div>
                    <span className="hidden sm:inline">{label}</span>
                  </div>
                  {num < 4 && <div className="w-4 h-px bg-border" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* ─── STEP 1 — FUENTE ─── */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-medium">
                  Fuente del material <span className="text-destructive">*</span>
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {(["manual", "monthly_plan", "reinforcement", "evaluation"] as const).map((type) => (
                    <button
                      key={type}
                      id={`source-type-${type}`}
                      data-testid={`source-${type}-btn`}
                      type="button"
                      onClick={() => setSourceType(type)}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        sourceType === type
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/30"
                      }`}
                    >
                      <div className={`w-4 h-4 mt-0.5 rounded-full border-2 shrink-0 flex items-center justify-center ${sourceType === type ? "border-primary" : "border-muted-foreground/40"}`}>
                        {sourceType === type && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <div>
                        <p className="text-xs font-semibold">
                          {type === "manual"
                            ? "Manual"
                            : type === "monthly_plan"
                            ? "Desde planificación"
                            : type === "reinforcement"
                            ? "Desde reforzamiento"
                            : "Desde evaluación"}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {type === "manual"
                            ? "Ingresa los contenidos directamente"
                            : type === "monthly_plan"
                            ? "Usa semanas de una planificación mensual"
                            : type === "reinforcement"
                            ? "Usa sugerencias de reforzamiento pedagógico"
                            : "Usa contenidos de una evaluación existente"}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {sourceType === "monthly_plan" && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      Planificación mensual <span className="text-destructive">*</span>
                    </Label>
                    {filteredPlans.length === 0 ? (
                      <p className="text-xs text-muted-foreground border rounded-lg p-3 bg-muted/20">
                        No tienes planificaciones mensuales disponibles.{" "}
                        <Link href="/app/planificacion-mensual" className="text-primary hover:underline">
                          Crear planificación
                        </Link>
                      </p>
                    ) : (
                      <select
                        value={sourcePlanId}
                        onChange={(e) => handlePlanChange(e.target.value)}
                        className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        disabled={isPending}
                      >
                        <option value="">Selecciona una planificación…</option>
                        {filteredPlans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.subject}{p.level ? ` · ${p.level}` : ""} — {p.month_year}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {sourcePlanId && availableWeeks.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        Semanas a incluir <span className="text-destructive">*</span>
                        <span className="font-normal text-muted-foreground ml-1">(máx. 6)</span>
                      </Label>
                      <div className="space-y-1.5">
                        {availableWeeks.map((w) => {
                          const selected = sourceWeekIds.includes(w.id);
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => toggleWeek(w.id)}
                              className={`w-full flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                                selected
                                  ? "border-primary bg-primary/5"
                                  : "border-border hover:border-primary/30"
                              }`}
                            >
                              <div className={`w-4 h-4 mt-0.5 rounded shrink-0 border-2 flex items-center justify-center ${selected ? "border-primary bg-primary" : "border-muted-foreground/40"}`}>
                                {selected && <span className="text-[9px] text-primary-foreground font-bold">✓</span>}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-medium">
                                  {w.week_label ?? `Semana ${w.week_number}`}
                                </p>
                                {w.proposed_content && (
                                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                    {w.proposed_content}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {sourcePlanId && availableWeeks.length === 0 && (
                    <p className="text-xs text-muted-foreground border rounded-lg p-3 bg-muted/20">
                      Esta planificación no tiene semanas disponibles.
                    </p>
                  )}
                </>
              )}

              {sourceType === "reinforcement" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium" htmlFor="source-reinforcement-select">
                    Sugerencia de reforzamiento <span className="text-destructive">*</span>
                  </Label>
                  {(context.reinforcements ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground border rounded-lg p-3 bg-muted/20">
                      No tienes sugerencias de reforzamiento disponibles.
                    </p>
                  ) : (
                    <select
                      id="source-reinforcement-select"
                      data-testid="source-reinforcement-select"
                      value={sourceReinforcementId}
                      onChange={(e) => handleReinforcementChange(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      disabled={isPending}
                    >
                      <option value="">Selecciona una sugerencia de reforzamiento…</option>
                      {(context.reinforcements ?? []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}{r.subject ? ` (${r.subject})` : ""}{r.level ? ` · ${r.level}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {sourceType === "evaluation" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium" htmlFor="source-evaluation-select">
                    Evaluación existente <span className="text-destructive">*</span>
                  </Label>
                  {(context.evaluations ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground border rounded-lg p-3 bg-muted/20">
                      No tienes evaluaciones disponibles para usar como base.{" "}
                      <Link href="/app/evaluaciones" className="text-primary hover:underline">
                        Crear evaluación
                      </Link>
                    </p>
                  ) : (
                    <select
                      id="source-evaluation-select"
                      data-testid="source-evaluation-select"
                      value={sourceEvaluationId}
                      onChange={(e) => handleEvaluationChange(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      disabled={isPending}
                    >
                      <option value="">Selecciona una evaluación…</option>
                      {(context.evaluations ?? []).map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}{ev.subject ? ` (${ev.subject})` : ""}{ev.assessment_type ? ` · ${ASSESSMENT_TYPE_LABELS[ev.assessment_type] || "Evaluación"}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 2 — CURSO Y ASIGNATURA ─── */}
          {step === 2 && (
            <div className="space-y-4">
              {context.courses.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Curso (opcional)</Label>
                  <select
                    value={courseId}
                    onChange={(e) => handleCourseChange(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    disabled={isPending}
                  >
                    <option value="">Sin curso específico</option>
                    {context.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.level ? ` · ${c.level}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-subject" className="text-xs font-medium">
                    Asignatura <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="wiz-subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Ej: Matemáticas, Lenguaje…"
                    className="h-9 text-sm"
                    disabled={isPending}
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-level" className="text-xs font-medium">Nivel / Grado</Label>
                  <Input
                    id="wiz-level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    placeholder="Ej: 6° Básico, 2° Medio…"
                    className="h-9 text-sm"
                    disabled={isPending}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wiz-title" className="text-xs font-medium">
                  Título del material <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="wiz-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Prueba Unidad 3 — Fracciones"
                  className="h-9 text-sm"
                  disabled={isPending}
                  maxLength={160}
                />
                <p className="text-[11px] text-muted-foreground text-right">{title.length}/160</p>
              </div>
            </div>
          )}

          {/* ─── STEP 3 — CONTENIDOS Y PREGUNTAS ─── */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wiz-contents" className="text-xs font-medium">
                  {sourceType === "monthly_plan"
                    ? "Contenidos adicionales (opcional)"
                    : "Contenidos a evaluar"}
                  <span className="font-normal text-muted-foreground ml-1">(máx. 6000 car.)</span>
                </Label>
                {sourceType === "monthly_plan" && (
                  <p className="text-[11px] text-muted-foreground">
                    Los contenidos de las semanas seleccionadas se usarán automáticamente. Puedes agregar más aquí.
                  </p>
                )}
                <Textarea
                  id="wiz-contents"
                  value={contentsText}
                  onChange={(e) => setContentsText(e.target.value)}
                  placeholder={
                    sourceType === "monthly_plan"
                      ? "Contenidos adicionales o aclaraciones…"
                      : "Describe los contenidos, temas o unidades que se evaluarán…"
                  }
                  className="text-sm min-h-[100px] resize-y"
                  disabled={isPending}
                  maxLength={6000}
                />
                <p className="text-[11px] text-muted-foreground text-right">{contentsText.length}/6000</p>
              </div>

              <div className="space-y-1.5">
                <CurriculumOaPicker
                  id="wiz-objective"
                  subject={subject}
                  level={level}
                  value={objectiveText}
                  onChange={(val) => setObjectiveText(val)}
                  disabled={isPending}
                  maxLength={2000}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">
                  Tipos de preguntas <span className="text-destructive">*</span>
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {QUESTION_TYPE_KEYS.map((type) => {
                    const selected = questionTypes.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleQuestionType(type)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-background border-border text-muted-foreground hover:border-primary/40"
                        }`}
                        disabled={isPending}
                      >
                        {QUESTION_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Dificultad</Label>
                <div className="flex gap-2">
                  {(["easy", "mixed", "hard"] as TestPrepDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        difficulty === d
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/30"
                      }`}
                      disabled={isPending}
                    >
                      {DIFFICULTY_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-total-q" className="text-xs font-medium">
                    N° de preguntas
                    <span className="font-normal text-muted-foreground ml-1">(opcional)</span>
                  </Label>
                  <Input
                    id="wiz-total-q"
                    type="number"
                    min={1}
                    max={80}
                    value={totalQuestions}
                    onChange={(e) => setTotalQuestions(e.target.value)}
                    placeholder="Ej: 20"
                    className="h-9 text-sm"
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-total-p" className="text-xs font-medium">
                    Puntaje total
                    <span className="font-normal text-muted-foreground ml-1">(opcional)</span>
                  </Label>
                  <Input
                    id="wiz-total-p"
                    type="number"
                    min={1}
                    max={200}
                    value={totalPoints}
                    onChange={(e) => setTotalPoints(e.target.value)}
                    placeholder="Ej: 40"
                    className="h-9 text-sm"
                    disabled={isPending}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Modo de generación IA</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {AI_MODES_UI.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCreditMode(opt.value as TestPrepCreditMode)}
                      className={`flex flex-col gap-0.5 rounded-lg border p-2.5 text-left transition-colors ${
                        creditMode === opt.value
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/30"
                      }`}
                      disabled={isPending}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-[11px] text-muted-foreground">{opt.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-xs font-medium">Incluir respuestas</p>
                  <p className="text-[11px] text-muted-foreground">El documento incluirá la clave de respuestas</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeAnswers(!includeAnswers)}
                  disabled={isPending}
                  className={`relative w-9 h-5 rounded-full transition-colors ${
                    includeAnswers ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      includeAnswers ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP 4 — REVISIÓN ─── */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  Resumen del material
                </p>

                <div className="space-y-2 text-xs">
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Título</span>
                    <span className="font-medium">{title}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Asignatura</span>
                    <span>{subject}{level ? ` · ${level}` : ""}</span>
                  </div>
                  {courseId && (
                    <div className="flex gap-2">
                      <span className="text-muted-foreground w-28 shrink-0">Curso</span>
                      <span>{context.courses.find((c) => c.id === courseId)?.name ?? courseId}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Fuente</span>
                    <span>
                      {sourceType === "manual"
                        ? "Manual"
                        : sourceType === "monthly_plan"
                        ? `Planificación (${sourceWeekIds.length} semana${sourceWeekIds.length !== 1 ? "s" : ""})`
                        : sourceType === "reinforcement"
                        ? `Reforzamiento (${(context.reinforcements ?? []).find((r) => r.id === sourceReinforcementId)?.title || "Seleccionado"})`
                        : `Evaluación (${(context.evaluations ?? []).find((e) => e.id === sourceEvaluationId)?.title || "Seleccionada"})`}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Dificultad</span>
                    <span>{DIFFICULTY_LABELS[difficulty]}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Tipos de pregunta</span>
                    <span className="flex flex-wrap gap-1">
                      {questionTypes.map((t) => (
                        <span key={t} className="px-1.5 py-0.5 bg-primary/10 text-primary rounded text-[10px] font-medium">
                          {QUESTION_TYPE_LABELS[t] ?? t}
                        </span>
                      ))}
                    </span>
                  </div>
                  {totalQuestions && (
                    <div className="flex gap-2">
                      <span className="text-muted-foreground w-28 shrink-0">Preguntas</span>
                      <span>{totalQuestions}</span>
                    </div>
                  )}
                  {totalPoints && (
                    <div className="flex gap-2">
                      <span className="text-muted-foreground w-28 shrink-0">Puntaje total</span>
                      <span>{totalPoints} pts</span>
                    </div>
                  )}
                  {objectiveText && (
                    <div className="flex gap-2">
                      <span className="text-muted-foreground w-28 shrink-0">Objetivo</span>
                      <span className="line-clamp-2 text-foreground font-medium">{objectiveText}</span>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Respuestas</span>
                    <span>{includeAnswers ? "Incluidas" : "No incluidas"}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-muted-foreground w-28 shrink-0">Modo IA</span>
                    <span>{AI_MODES_UI.find((o) => o.value === creditMode)?.label}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                <div className="flex items-start gap-2">
                  <BookOpen className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-medium text-primary">¿Qué pasará a continuación?</p>
                    <p className="text-muted-foreground">
                      Se creará el documento como borrador. Desde la página de detalle podrás generar las preguntas con IA, revisar el contenido y exportar el material.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Error */}
          {clientError && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2.5 text-xs text-destructive font-medium flex items-center gap-2">
              <ListChecks className="w-3.5 h-3.5 shrink-0" />
              {clientError}
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            {step > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={goBack}
                disabled={isPending}
                className="h-8 text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                Atrás
              </Button>
            ) : (
              <div />
            )}

            {step < 4 ? (
              <Button
                type="button"
                size="sm"
                onClick={goNext}
                disabled={isPending}
                className="h-8 text-xs"
              >
                Siguiente
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleSubmit}
                disabled={isPending}
                className="h-8 text-xs"
              >
                {isPending ? "Creando…" : "Crear material"}
                {!isPending && <CheckCircle2 className="w-3.5 h-3.5 ml-1" />}
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
