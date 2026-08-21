"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { generateReinforcementSuggestion } from "@/app/actions/reinforcement";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { SafeModeNotice } from "@/components/ai-safety/safe-mode-notice";

interface GenerateReinforcementButtonProps {
  courses?: { id: string; name: string }[];
}

export function GenerateReinforcementButton({ courses = [] }: GenerateReinforcementButtonProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  const [courseId, setCourseId] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [learningObjective, setLearningObjective] = useState("");
  const [evidenceContext, setEvidenceContext] = useState("");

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

  async function handleGenerate() {
    if (!requireAuth()) return;
    if (!subject.trim()) {
      toast.error("Indica la asignatura antes de generar");
      return;
    }
    setLoading(true);

    const currentPayload = JSON.stringify({
      courseId: courseId || null,
      subject: subject || null,
      level: level || null,
      learningObjective: learningObjective || null,
      evidenceContext: evidenceContext || null,
    });

    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateReinforcementSuggestion({
        courseId: courseId || null,
        subject: subject || null,
        level: level || null,
        learningObjective: learningObjective || null,
        evidenceContext: evidenceContext || null,
        idempotencyKey: currentKey,
      });
      toast.success(`Sugerencia "${result.suggestion?.title}" generada con IA`);
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al generar sugerencia");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar sugerencias de reforzamiento con IA"
      />
      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Generar sugerencia de reforzamiento con IA
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <div className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="rf-course" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="rf-course"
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
                <Label htmlFor="rf-subject" className="text-xs">Asignatura *</Label>
                <Input
                  id="rf-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej: Matemáticas"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rf-level" className="text-xs">Nivel</Label>
                <Input
                  id="rf-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="Ej: 7mo Básico"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="rf-oa" className="text-xs">Objetivo de aprendizaje</Label>
                <Input
                  id="rf-oa"
                  value={learningObjective}
                  onChange={(e) => setLearningObjective(e.target.value)}
                  placeholder="Ej: OA3 — Fracciones"
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <SafeModeNotice variant="yellow" compact={true} className="my-2" />
            <div className="space-y-1">
              <Label htmlFor="rf-context" className="text-xs">Contexto del estudiante (opcional)</Label>
              <textarea
                id="rf-context"
                value={evidenceContext}
                onChange={(e) => setEvidenceContext(e.target.value)}
                rows={2}
                placeholder="Ej: Alumno con bajo rendimiento en las últimas 2 evaluaciones, ausencias frecuentes..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="gap-2 w-full sm:w-auto"
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Generando...</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Generar sugerencia</>
              )}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
