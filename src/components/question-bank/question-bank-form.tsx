"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { createQuestionBankItem } from "@/app/actions/question-bank";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface QuestionBankFormProps {
  courses?: { id: string; name: string }[];
}

export function QuestionBankForm({ courses = [] }: QuestionBankFormProps) {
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
      const result = await createQuestionBankItem(formData);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Pregunta guardada en el banco");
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
        featureName="agregar preguntas al banco"
      />
      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" />
            Agregar pregunta manualmente
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <form onSubmit={handleSubmit} className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="course_id" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="course_id"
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
                <Label htmlFor="question_type" className="text-xs">Tipo</Label>
                <select
                  id="question_type"
                  name="question_type"
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="open">Pregunta abierta</option>
                  <option value="multiple_choice">Opción múltiple</option>
                  <option value="true_false">Verdadero / Falso</option>
                  <option value="short_answer">Respuesta breve</option>
                  <option value="essay">Desarrollo</option>
                  <option value="other">Otra</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="subject" className="text-xs">Asignatura</Label>
                <Input id="subject" name="subject" placeholder="Ej: Matemática" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="level" className="text-xs">Nivel</Label>
                <Input id="level" name="level" placeholder="Ej: 4to Básico" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="learning_objective" className="text-xs">OA / Objetivo</Label>
                <Input id="learning_objective" name="learning_objective" placeholder="Ej: OA3" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="skill" className="text-xs">Habilidad</Label>
                <Input id="skill" name="skill" placeholder="Ej: Comprensión lectora" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="difficulty" className="text-xs">Dificultad</Label>
                <select
                  id="difficulty"
                  name="difficulty"
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="easy">Fácil</option>
                  <option value="medium">Media</option>
                  <option value="hard">Difícil</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="tags" className="text-xs">Etiquetas (separadas por coma)</Label>
                <Input id="tags" name="tags" placeholder="Ej: fracciones, decimales" className="h-9 text-sm" />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="question_text" className="text-xs">Pregunta *</Label>
              <textarea
                id="question_text"
                name="question_text"
                required
                rows={3}
                placeholder="Escribe la pregunta aquí..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="answer_key" className="text-xs">Respuesta esperada / Pauta</Label>
              <textarea
                id="answer_key"
                name="answer_key"
                rows={2}
                placeholder="Respuesta o criterios de corrección..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="explanation" className="text-xs">Explicación pedagógica (opcional)</Label>
              <textarea
                id="explanation"
                name="explanation"
                rows={2}
                placeholder="Por qué se evalúa esto, qué errores frecuentes evitar..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Guardar pregunta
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
