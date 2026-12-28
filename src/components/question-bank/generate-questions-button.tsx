"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { generateQuestionBankItems } from "@/app/actions/question-bank";
import { getAiOperationEstimateForUi } from "@/app/actions/ai-credits-ui";
import { AiCreditConfirmationDialog } from "@/components/ai-credits/ai-credit-confirmation-dialog";
import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box";
import { AiCreditModeSelector } from "@/components/ai-credits/ai-credit-mode-selector";
import type { CreditMode } from "@/components/ai-credits/ai-credit-mode-selector";
import { AiCreditConfirmationPreference } from "@/components/ai-credits/ai-credit-confirmation-preference";
import type { AiOperationEstimate } from "@/app/actions/ai-credits-ui";
import { useAiCreditConfirmationPreference } from "@/hooks/use-ai-credit-confirmation-preference";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface GenerateQuestionsButtonProps {
  courses?: { id: string; name: string }[];
}

export function GenerateQuestionsButton({ courses = [] }: GenerateQuestionsButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [courseId, setCourseId] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [learningObjective, setLearningObjective] = useState("");
  const [skill, setSkill] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [questionType, setQuestionType] = useState("open");
  const [count, setCount] = useState(3);
  const [context, setContext] = useState("");

  // Credits mode state
  const [selectedMode, setSelectedMode] = useState<CreditMode>("standard");
  const [estimateData, setEstimateData] = useState<Pick<AiOperationEstimate, "hasAhorroMode" | "hasCompletoMode"> | null>(null);

  // Credits confirmation preference
  const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference();

  // Credits confirmation state
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingEstimate, setPendingEstimate] = useState<AiOperationEstimate | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  function requireAuth(): boolean {
    if (isLoading) {
      toast.info("Verificando sesión. Intenta nuevamente en un momento.");
      return false;
    }
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      return false;
    }
    return true;
  }

  function handleToggle() {
    if (!open && !requireAuth()) return;
    setOpen((v) => !v);
  }

  // ── Core generation ────────────────────────────────────────────────────────

  async function doGenerate() {
    setLoading(true);

    const currentPayload = JSON.stringify({
      courseId: courseId || null,
      subject: subject || null,
      level: level || null,
      learningObjective: learningObjective || null,
      skill: skill || null,
      difficulty,
      questionType,
      count,
      context: context || null,
      creditMode: selectedMode,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateQuestionBankItems({
        courseId: courseId || null,
        subject: subject || null,
        level: level || null,
        learningObjective: learningObjective || null,
        skill: skill || null,
        difficulty,
        questionType,
        count,
        context: context || null,
        creditMode: selectedMode,
        idempotencyKey: currentKey,
      });
      if ("code" in result && result.code === "AUTH_REQUIRED") {
        setAuthDialogOpen(true);
        return;
      }
      if ("error" in result && result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${result.count} pregunta(s) generada(s) con IA`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al generar preguntas");
    } finally {
      setLoading(false);
    }
  }

  // ── Generation with credits confirmation ───────────────────────────────────

  async function handleGenerate() {
    if (!requireAuth()) return;
    if (!subject.trim()) {
      toast.error("Indica la asignatura antes de generar");
      return;
    }

    setLoading(true);
    try {
      const estimateResult = await getAiOperationEstimateForUi("generate_question_bank");
      if (estimateResult.ok && confirmBeforeGenerate) {
        setPendingEstimate(estimateResult);
        setLoading(false);
        setConfirmationOpen(true);
        return;
      }
      // confirmBeforeGenerate=false, or credits UI off/unavailable → generate directly
    } catch {
      // Estimate fetch failed unexpectedly → generate directly
    }

    await doGenerate();
  }

  async function handleConfirm() {
    setConfirmationOpen(false);
    await doGenerate();
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar preguntas con IA"
      />

      {/* Credits confirmation dialog */}
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title="Generar Banco de preguntas"
        description="La IA creará preguntas según los criterios seleccionados. Revisa el consumo estimado antes de continuar."
        estimate={pendingEstimate}
        selectedMode={selectedMode}
        onConfirm={handleConfirm}
        loading={loading}
        onDisableConfirmation={() => setConfirmBeforeGenerate(false)}
      />

      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
          data-testid="ai-smoke-generate-accordion"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Generar preguntas con IA
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <div className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="gen-course" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="gen-course"
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">Todos los cursos</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="gen-subject" className="text-xs">Asignatura *</Label>
                <Input
                  id="gen-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej: Matemática"
                  className="h-9 text-sm"
                  data-testid="ai-smoke-input"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-level" className="text-xs">Nivel</Label>
                <Input
                  id="gen-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="Ej: 4to Básico"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-oa" className="text-xs">Objetivo de aprendizaje</Label>
                <Input
                  id="gen-oa"
                  value={learningObjective}
                  onChange={(e) => setLearningObjective(e.target.value)}
                  placeholder="Ej: OA3 — Fracciones"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-skill" className="text-xs">Habilidad</Label>
                <Input
                  id="gen-skill"
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  placeholder="Ej: Resolución de problemas"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-type" className="text-xs">Tipo de pregunta</Label>
                <select
                  id="gen-type"
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="open">Pregunta abierta</option>
                  <option value="multiple_choice">Opción múltiple</option>
                  <option value="true_false">Verdadero / Falso</option>
                  <option value="short_answer">Respuesta breve</option>
                  <option value="essay">Desarrollo</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-difficulty" className="text-xs">Dificultad</Label>
                <select
                  id="gen-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="easy">Fácil</option>
                  <option value="medium">Media</option>
                  <option value="hard">Difícil</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="gen-count" className="text-xs">Cantidad (máx. 10)</Label>
                <Input
                  id="gen-count"
                  type="number"
                  min={1}
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Math.min(10, Math.max(1, Number(e.target.value))))}
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="gen-context" className="text-xs">Contexto adicional (opcional)</Label>
              <Input
                id="gen-context"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Ej: Unidad de números decimales, evaluación de fin de unidad"
                className="h-9 text-sm"
              />
            </div>
            <AiCreditModeSelector
              selectedMode={selectedMode}
              onModeChange={setSelectedMode}
              hasAhorroMode={estimateData?.hasAhorroMode ?? false}
              hasCompletoMode={estimateData?.hasCompletoMode ?? false}
            />
            <AiCreditEstimateBox
              operationType="generate_question_bank"
              mode={selectedMode}
              onEstimateLoaded={setEstimateData}
            />
            <AiCreditConfirmationPreference
              checked={confirmBeforeGenerate}
              onChange={setConfirmBeforeGenerate}
            />
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="gap-2 w-full sm:w-auto"
              data-testid="ai-smoke-generate-button"
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Verificando...</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Generar {count} pregunta(s)</>
              )}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
