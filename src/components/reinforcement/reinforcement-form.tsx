"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { createManualReinforcementSuggestion } from "@/app/actions/reinforcement";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface ReinforcementFormProps {
  courses?: { id: string; name: string }[];
}

export function ReinforcementForm({ courses = [] }: ReinforcementFormProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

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

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!requireAuth()) return;
    setLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const result = await createManualReinforcementSuggestion(formData);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Sugerencia de reforzamiento guardada");
      (e.target as HTMLFormElement).reset();
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="agregar sugerencias de reforzamiento"
      />
      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" />
            Agregar sugerencia manualmente
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <form onSubmit={handleSubmit} className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="rf-title" className="text-xs">Título *</Label>
                <Input
                  id="rf-title"
                  name="title"
                  required
                  placeholder="Ej: Reforzamiento fracciones — 7mo B"
                  className="h-9 text-sm"
                />
              </div>
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="rf-course-m" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="rf-course-m"
                    name="course_id"
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">Sin curso</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="rf-subject-m" className="text-xs">Asignatura</Label>
                <Input
                  id="rf-subject-m"
                  name="subject"
                  placeholder="Ej: Matemáticas"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rf-level-m" className="text-xs">Nivel</Label>
                <Input
                  id="rf-level-m"
                  name="level"
                  placeholder="Ej: 7mo Básico"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rf-oa-m" className="text-xs">OA / Objetivo</Label>
                <Input
                  id="rf-oa-m"
                  name="learning_objective"
                  placeholder="Ej: OA3 — Fracciones"
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="rf-summary-m" className="text-xs">Resumen *</Label>
              <textarea
                id="rf-summary-m"
                name="summary"
                required
                rows={3}
                placeholder="Describe el plan de reforzamiento..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rf-actions-m" className="text-xs">Acciones sugeridas (una por línea, opcional)</Label>
              <textarea
                id="rf-actions-m"
                name="suggested_actions"
                rows={3}
                placeholder={"Ej:\nResolver 3 ejercicios de fracciones guiados.\nRevisar errores con material concreto.\nAplicar ticket de salida al final de clase."}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rf-notes-m" className="text-xs">Notas del docente (opcional)</Label>
              <textarea
                id="rf-notes-m"
                name="teacher_notes"
                rows={2}
                placeholder="Observaciones personales..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Guardar sugerencia
              </Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
