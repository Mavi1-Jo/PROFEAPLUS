"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { generateTeachingResource } from "@/app/actions/resources";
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

interface GenerateResourceButtonProps {
  courses?: { id: string; name: string }[];
}

const RESOURCE_TYPES = [
  { value: "activity", label: "Actividad en clase" },
  { value: "worksheet", label: "Guía de trabajo" },
  { value: "reading", label: "Texto de lectura" },
  { value: "strategy", label: "Estrategia pedagógica" },
  { value: "guide", label: "Guía docente" },
  { value: "other", label: "Otro" },
];

function resolveResourceOperationType(resourceType: string): string {
  return resourceType === "guide" || resourceType === "worksheet"
    ? "generate_teaching_resource_guide"
    : "generate_teaching_resource_simple";
}

export function GenerateResourceButton({ courses = [] }: GenerateResourceButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [courseId, setCourseId] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [learningObjective, setLearningObjective] = useState("");
  const [resourceType, setResourceType] = useState("activity");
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

  // When resourceType changes, reset mode to standard since available modes differ by type
  function handleResourceTypeChange(newType: string) {
    setResourceType(newType);
    setSelectedMode("standard");
    setEstimateData(null);
  }

  // ── Core generation ────────────────────────────────────────────────────────

  async function doGenerate() {
    setLoading(true);

    const currentPayload = JSON.stringify({
      courseId: courseId || null,
      subject: subject || null,
      level: level || null,
      learningObjective: learningObjective || null,
      resourceType,
      context: context || null,
      creditMode: selectedMode,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateTeachingResource({
        courseId: courseId || null,
        subject: subject || null,
        level: level || null,
        learningObjective: learningObjective || null,
        resourceType,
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
      toast.success(`Recurso "${result.resource?.title}" generado con IA`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al generar recurso");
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
      const operationType = resolveResourceOperationType(resourceType);
      const estimateResult = await getAiOperationEstimateForUi(operationType);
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

  const isGuideType = resourceType === "guide" || resourceType === "worksheet";
  const confirmationTitle = isGuideType ? "Generar Guía pedagógica" : "Generar Recurso pedagógico";
  const confirmationDescription = isGuideType
    ? "La IA creará una guía docente o de trabajo completa. Revisa el consumo estimado antes de continuar."
    : "La IA creará el recurso pedagógico según los criterios seleccionados. Revisa el consumo estimado antes de continuar.";

  const currentOperationType = resolveResourceOperationType(resourceType);

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar recursos con IA"
      />

      {/* Credits confirmation dialog */}
      <AiCreditConfirmationDialog
        open={confirmationOpen}
        onOpenChange={setConfirmationOpen}
        title={confirmationTitle}
        description={confirmationDescription}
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
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Generar recurso con IA
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <div className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="res-course" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="res-course"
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
                <Label htmlFor="res-type" className="text-xs">Tipo de recurso</Label>
                <select
                  id="res-type"
                  value={resourceType}
                  onChange={(e) => handleResourceTypeChange(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="res-subject" className="text-xs">Asignatura *</Label>
                <Input
                  id="res-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej: Ciencias Naturales"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="res-level" className="text-xs">Nivel</Label>
                <Input
                  id="res-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="Ej: 5to Básico"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="res-oa" className="text-xs">Objetivo de aprendizaje</Label>
                <Input
                  id="res-oa"
                  value={learningObjective}
                  onChange={(e) => setLearningObjective(e.target.value)}
                  placeholder="Ej: OA5 — El sistema solar"
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-context" className="text-xs">Contexto adicional (opcional)</Label>
              <Input
                id="res-context"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Ej: Para reforzamiento en casa, nivel básico"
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
              operationType={currentOperationType}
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
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Verificando...</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Generar recurso</>
              )}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
