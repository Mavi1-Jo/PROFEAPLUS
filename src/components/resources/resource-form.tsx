"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { createTeachingResource } from "@/app/actions/resources";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface ResourceFormProps {
  courses?: { id: string; name: string }[];
}

const RESOURCE_TYPES = [
  { value: "activity", label: "Actividad" },
  { value: "worksheet", label: "Guía de trabajo" },
  { value: "reading", label: "Lectura" },
  { value: "video", label: "Video" },
  { value: "link", label: "Enlace" },
  { value: "strategy", label: "Estrategia pedagógica" },
  { value: "guide", label: "Guía docente" },
  { value: "other", label: "Otro" },
];

export function ResourceForm({ courses = [] }: ResourceFormProps) {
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
      const result = await createTeachingResource(formData);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Recurso guardado en la biblioteca");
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
        featureName="agregar recursos a la biblioteca"
      />
      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" />
            Agregar recurso manualmente
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <form onSubmit={handleSubmit} className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="title" className="text-xs">Título *</Label>
                <Input id="title" name="title" required placeholder="Nombre del recurso" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="resource_type" className="text-xs">Tipo</Label>
                <select
                  id="resource_type"
                  name="resource_type"
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="course_id_res" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="course_id_res"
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
                <Label htmlFor="subject_res" className="text-xs">Asignatura</Label>
                <Input id="subject_res" name="subject" placeholder="Ej: Historia" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="level_res" className="text-xs">Nivel</Label>
                <Input id="level_res" name="level" placeholder="Ej: 6to Básico" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="learning_objective_res" className="text-xs">OA / Objetivo</Label>
                <Input id="learning_objective_res" name="learning_objective" placeholder="Ej: OA7" className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="url" className="text-xs">URL (opcional)</Label>
                <Input id="url" name="url" type="url" placeholder="https://..." className="h-9 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tags_res" className="text-xs">Etiquetas (separadas por coma)</Label>
                <Input id="tags_res" name="tags" placeholder="Ej: reforzamiento, lectura" className="h-9 text-sm" />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="description" className="text-xs">Descripción</Label>
              <textarea
                id="description"
                name="description"
                rows={2}
                placeholder="Describe el recurso brevemente..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="content_text" className="text-xs">Contenido del recurso</Label>
              <textarea
                id="content_text"
                name="content_text"
                rows={4}
                placeholder="Instrucciones, actividad, texto de lectura, estrategia..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Guardar recurso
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
