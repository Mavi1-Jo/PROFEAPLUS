"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { generateTeachingResource } from "@/app/actions/resources";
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
    try {
      const result = await generateTeachingResource({
        courseId: courseId || null,
        subject: subject || null,
        level: level || null,
        learningObjective: learningObjective || null,
        resourceType,
        context: context || null,
      });
      toast.success(`Recurso "${result.resource?.title}" generado con IA`);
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

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="generar recursos con IA"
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
                  onChange={(e) => setResourceType(e.target.value)}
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
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="gap-2 w-full sm:w-auto"
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Generando...</>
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
