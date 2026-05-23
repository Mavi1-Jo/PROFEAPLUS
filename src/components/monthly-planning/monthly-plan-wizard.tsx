"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CalendarDays,
  FileText,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Info,
  Users,
  Bell,
  ListTodo,
  AlertCircle,
} from "lucide-react";
import {
  createMonthlyPlanWithDocument,
  getMonthlyPlanningCourseContext,
} from "@/app/actions/monthly-planning";
import type {
  MonthlyPlanCreditMode,
  MonthlyPlanDocumentType,
  MonthlyPlanningCourseContext,
} from "@/app/actions/monthly-planning";
import { DATA_LIMITS } from "@/lib/data-limits";

const CREDIT_MODE_OPTIONS: { value: MonthlyPlanCreditMode; label: string; description: string }[] = [
  { value: "ahorro", label: "Ahorro", description: "Respuestas más cortas, menor costo de créditos" },
  { value: "standard", label: "Estándar", description: "Balance óptimo entre detalle y costo" },
  { value: "completo", label: "Completo", description: "Máximo detalle, mayor costo de créditos" },
];

const DOCUMENT_TYPE_OPTIONS: { value: MonthlyPlanDocumentType; label: string }[] = [
  { value: "oa_curriculum", label: "OA / Currículum" },
  { value: "temario", label: "Temario" },
  { value: "pauta_utp", label: "Pauta UTP" },
  { value: "planificacion", label: "Planificación institucional" },
  { value: "programa", label: "Programa de estudio" },
  { value: "otro", label: "Otro documento" },
];

const OBJECTIVE_WARNING_THRESHOLD = 400;

interface MonthlyPlanWizardProps {
  courses: { id: string; name: string }[];
}

export function MonthlyPlanWizard({ courses }: MonthlyPlanWizardProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [isPending, startTransition] = useTransition();
  const [clientError, setClientError] = useState<string | null>(null);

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

  // Step 1 fields
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [courseId, setCourseId] = useState("");
  const [monthYear, setMonthYear] = useState("");
  const [weeksCount, setWeeksCount] = useState<4 | 5>(4);
  const [hoursPerWeek, setHoursPerWeek] = useState("");
  const [generalObjective, setGeneralObjective] = useState("");
  const [teachingStyle, setTeachingStyle] = useState("");
  const [inclusiveFocus, setInclusiveFocus] = useState(false);
  const [creditMode, setCreditMode] = useState<MonthlyPlanCreditMode>("standard");

  // Step 2 fields
  const [documentName, setDocumentName] = useState("");
  const [documentType, setDocumentType] = useState<MonthlyPlanDocumentType | "">("");
  const [documentText, setDocumentText] = useState("");

  // Course context — no synchronous setState inside effect
  const [courseContext, setCourseContext] = useState<MonthlyPlanningCourseContext | null>(null);
  const [contextLoadedFor, setContextLoadedFor] = useState<string | null>(null);
  const isLoadingContext = !!courseId && contextLoadedFor !== courseId;

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    getMonthlyPlanningCourseContext(courseId)
      .then((ctx) => {
        if (!cancelled) {
          setCourseContext(ctx);
          setContextLoadedFor(courseId);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCourseContext(null);
          setContextLoadedFor(courseId);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  function validateStep1(): string | null {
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

  function handleNextStep() {
    setClientError(null);
    if (!requireAuth()) return;
    const err = validateStep1();
    if (err) {
      setClientError(err);
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setClientError(null);

    if (!requireAuth()) return;

    const step1Err = validateStep1();
    if (step1Err) {
      setClientError(step1Err);
      setStep(1);
      return;
    }

    if (documentText.trim() && !documentName.trim()) {
      setClientError("Ingresa un nombre para el documento base.");
      return;
    }

    const hoursNum = hoursPerWeek ? parseInt(hoursPerWeek, 10) : null;

    const hasDocument = !!(documentText.trim() && documentName.trim());

    startTransition(async () => {
      const result = await createMonthlyPlanWithDocument(
        {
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
        },
        hasDocument
          ? {
              document_name: documentName.trim(),
              document_type: documentType ? (documentType as MonthlyPlanDocumentType) : null,
              content_text: documentText.trim(),
            }
          : null
      );

      if (!result.ok) {
        setClientError(result.error);
        return;
      }

      toast.success("Planificación creada correctamente");
      router.push(`/app/planificacion-mensual/${result.data.id}`);
    });
  }

  const objectiveLength = generalObjective.length;
  const objectiveWarning = objectiveLength > OBJECTIVE_WARNING_THRESHOLD && objectiveLength <= DATA_LIMITS.monthlyPlanningGeneralObjective;
  const objectiveError = objectiveLength > DATA_LIMITS.monthlyPlanningGeneralObjective;

  return (
    <>
    <AuthRequiredDialog
      open={authDialogOpen}
      onOpenChange={setAuthDialogOpen}
      featureName="crear planificaciones mensuales"
    />
    <div id="monthly-plan-wizard" className="border rounded-xl bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Nueva planificación mensual</h2>
            <p className="text-xs text-muted-foreground">
              {step === 1 ? "Paso 1 de 2 — Datos del mes" : "Paso 2 de 2 — Documento base"}
            </p>
          </div>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-2 mt-3">
          <div className={`flex items-center gap-1.5 text-xs font-medium ${step === 1 ? "text-primary" : "text-muted-foreground"}`}>
            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${step === 1 ? "bg-primary text-primary-foreground" : "bg-primary/20 text-primary"}`}>
              {step > 1 ? "✓" : "1"}
            </div>
            Datos del mes
          </div>
          <div className="w-6 h-px bg-border" />
          <div className={`flex items-center gap-1.5 text-xs font-medium ${step === 2 ? "text-primary" : "text-muted-foreground"}`}>
            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${step === 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              2
            </div>
            Documento base
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="p-5 space-y-4">
          {/* ─── STEP 1 ─── */}
          {step === 1 && (
            <>
              {/* Asignatura */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-subject" className="text-xs font-medium">
                  Asignatura <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="wiz-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej: Matemáticas, Lenguaje, Historia…"
                  className="h-9 text-sm"
                  disabled={isPending}
                  autoFocus
                />
              </div>

              {/* Nivel + Curso */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-level" className="text-xs font-medium">
                    Nivel / Grado
                  </Label>
                  <Input
                    id="wiz-level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    placeholder="Ej: 6° Básico, 2° Medio…"
                    className="h-9 text-sm"
                    disabled={isPending}
                  />
                </div>
                {courses.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="wiz-course" className="text-xs font-medium">
                      Curso (opcional)
                    </Label>
                    <select
                      id="wiz-course"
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

              {/* Course context box */}
              {courseId && (
                <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 space-y-1.5">
                  <p className="text-xs font-medium text-primary flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    Contexto del curso
                  </p>
                  {isLoadingContext ? (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Cargando información del curso…
                    </p>
                  ) : courseContext ? (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {courseContext.studentCount > 0 && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Users className="w-3 h-3 shrink-0" />
                          {courseContext.studentCount} estudiante{courseContext.studentCount !== 1 ? "s" : ""}
                        </p>
                      )}
                      {courseContext.openAlerts > 0 && (
                        <p className="text-xs text-amber-700 flex items-center gap-1">
                          <Bell className="w-3 h-3 shrink-0" />
                          {courseContext.openAlerts} alerta{courseContext.openAlerts !== 1 ? "s" : ""} abierta{courseContext.openAlerts !== 1 ? "s" : ""}
                        </p>
                      )}
                      {courseContext.pendingTasks > 0 && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <ListTodo className="w-3 h-3 shrink-0" />
                          {courseContext.pendingTasks} tarea{courseContext.pendingTasks !== 1 ? "s" : ""} pendiente{courseContext.pendingTasks !== 1 ? "s" : ""}
                        </p>
                      )}
                      {courseContext.studentCount === 0 && courseContext.openAlerts === 0 && courseContext.pendingTasks === 0 && (
                        <p className="text-xs text-muted-foreground">Sin datos adicionales disponibles.</p>
                      )}
                    </div>
                  ) : null}
                  <p className="text-[11px] text-muted-foreground">
                    Profe A+ usará información disponible del curso para adaptar mejor la planificación.
                  </p>
                </div>
              )}

              {/* Mes + Semanas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-month" className="text-xs font-medium">
                    Mes de planificación <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="wiz-month"
                    type="month"
                    value={monthYear}
                    onChange={(e) => setMonthYear(e.target.value)}
                    className="h-9 text-sm"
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

              {/* Clases por semana */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-hours" className="text-xs font-medium">
                  Clases u horas por semana (opcional)
                </Label>
                <Input
                  id="wiz-hours"
                  type="number"
                  min={1}
                  max={20}
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(e.target.value)}
                  placeholder="Ej: 3"
                  className="h-9 text-sm w-32"
                  disabled={isPending}
                />
                <p className="text-[11px] text-muted-foreground">
                  Esto ayuda a distribuir mejor los contenidos del mes.
                </p>
              </div>

              {/* Objetivo general */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-objective" className="text-xs font-medium">
                  Objetivo general breve del mes (opcional)
                </Label>
                <Textarea
                  id="wiz-objective"
                  value={generalObjective}
                  onChange={(e) => setGeneralObjective(e.target.value)}
                  placeholder="Ej: Fortalecer lectura inicial y comprensión de textos breves."
                  rows={2}
                  className="text-sm resize-none"
                  disabled={isPending}
                  maxLength={DATA_LIMITS.monthlyPlanningGeneralObjective + 50}
                />
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">
                    Escribe una frase breve. El temario completo va en Documento base.
                  </p>
                  <span className={`text-[11px] shrink-0 tabular-nums ${objectiveError ? "text-destructive font-medium" : objectiveWarning ? "text-amber-600" : "text-muted-foreground"}`}>
                    {objectiveLength}/{DATA_LIMITS.monthlyPlanningGeneralObjective}
                  </span>
                </div>
                {objectiveWarning && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    Si estás pegando un temario completo, usa la sección Documento base del siguiente paso.
                  </p>
                )}
              </div>

              {/* Estilo de trabajo */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-style" className="text-xs font-medium">
                  Estilo de trabajo (opcional)
                </Label>
                <Input
                  id="wiz-style"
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

              {/* Modo IA */}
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
            </>
          )}

          {/* ─── STEP 2 ─── */}
          {step === 2 && (
            <>
              <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
                <p className="text-xs font-medium text-primary flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Documento base (opcional pero recomendado)
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Este documento será la base para proponer las semanas. El docente valida que el contenido sea correcto antes de generar el mapa.
                </p>
              </div>

              {/* Nombre del documento */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-docname" className="text-xs font-medium">
                  Nombre del documento{" "}
                  {documentText.trim() && <span className="text-destructive">*</span>}
                </Label>
                <Input
                  id="wiz-docname"
                  value={documentName}
                  onChange={(e) => setDocumentName(e.target.value)}
                  placeholder="Ej: Temario Historia 2° Medio Junio"
                  className="h-9 text-sm"
                  disabled={isPending}
                />
              </div>

              {/* Tipo de documento */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-doctype" className="text-xs font-medium">
                  Tipo de documento
                </Label>
                <select
                  id="wiz-doctype"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as MonthlyPlanDocumentType | "")}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  disabled={isPending}
                >
                  <option value="">Selecciona tipo (opcional)</option>
                  {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {/* Texto del documento */}
              <div className="space-y-1.5">
                <Label htmlFor="wiz-doctext" className="text-xs font-medium">
                  Contenido del documento
                </Label>
                <Textarea
                  id="wiz-doctext"
                  value={documentText}
                  onChange={(e) => setDocumentText(e.target.value)}
                  placeholder="Pega aquí el temario, OA, pauta UTP, programa o documento institucional que debe guiar la planificación del mes."
                  rows={8}
                  className="text-sm resize-y min-h-[140px]"
                  disabled={isPending}
                  maxLength={DATA_LIMITS.monthlyPlanningDocumentText + 100}
                />
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground">
                    Máximo {DATA_LIMITS.monthlyPlanningDocumentText.toLocaleString()} caracteres
                  </p>
                  <span className={`text-[11px] tabular-nums ${documentText.length > DATA_LIMITS.monthlyPlanningDocumentText ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                    {documentText.length.toLocaleString()}/{DATA_LIMITS.monthlyPlanningDocumentText.toLocaleString()}
                  </span>
                </div>
              </div>

              {!documentText.trim() && (
                <p className="text-[11px] text-muted-foreground bg-muted/40 border border-border rounded px-3 py-2">
                  Puedes continuar sin documento y agregarlo más tarde desde la página del plan.
                </p>
              )}
            </>
          )}
        </div>

        {/* Error */}
        {clientError && (
          <div className="px-5 pb-2">
            <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
              {clientError}
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-4 border-t bg-muted/20 flex items-center justify-between gap-3">
          {step === 1 ? (
            <>
              <p className="text-xs text-muted-foreground hidden sm:block">
                El documento base y el mapa semanal se agregan en el siguiente paso.
              </p>
              <Button
                type="button"
                onClick={handleNextStep}
                disabled={isPending}
                className="gap-2 ml-auto"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => { setStep(1); setClientError(null); }}
                disabled={isPending}
                className="gap-2"
              >
                <ChevronLeft className="w-4 h-4" />
                Atrás
              </Button>
              <Button type="submit" disabled={isPending} className="gap-2">
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Creando…
                  </>
                ) : (
                  <>
                    <CalendarDays className="w-4 h-4" />
                    Crear planificación
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </form>
    </div>
    </>
  );
}
