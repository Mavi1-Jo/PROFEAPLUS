"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createStudent } from "@/app/actions/students";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface Props {
  courseId?: string;
  courses?: Array<{ id: string; name: string }>;
  trigger?: React.ReactElement;
}

export function NewStudentModal({ courseId, courses, trigger }: Props) {
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses?.[0]?.id ?? "");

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

  function handleOpenChange(v: boolean) {
    if (v && !requireAuth()) return;
    setOpen(v);
  }

  async function handleSubmit(formData: FormData) {
    const targetCourseId = courseId || selectedCourseId;
    if (!targetCourseId) {
      toast.error("Debes seleccionar un curso");
      return;
    }
    setLoading(true);
    try {
      const res = await createStudent(targetCourseId, formData);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Alumno añadido exitosamente");
        setOpen(false);
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al crear el alumno");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="añadir alumnos" />
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger render={
          trigger ?? (
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Añadir Alumno
            </Button>
          )
        }/>
        <DialogContent>
          <form action={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Añadir Nuevo Alumno</DialogTitle>
              <DialogDescription>
                Registra un estudiante en este curso.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {!courseId && courses && courses.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="course_id">Curso asignado</Label>
                  <select
                    id="course_id"
                    name="course_id"
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    required
                    className="w-full border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                  >
                    <option value="" disabled>Selecciona un curso...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="first_name">Nombres</Label>
                <Input id="first_name" name="first_name" placeholder="Ej: Martina" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="last_name">Inicial del Apellido (Opcional)</Label>
                <Input id="last_name" name="last_name" placeholder="Ej: L." maxLength={2} />
                <p className="text-[11px] text-muted-foreground bg-muted/50 p-2 rounded-md mt-2 leading-relaxed">
                  <span className="font-semibold text-primary">Privacidad (Ley 21.719):</span> Para proteger la identidad de los menores de edad, sugerimos usar solo el nombre de pila y la inicial del apellido. Profe A+ no requiere los apellidos completos para generar informes de alta calidad.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notas Iniciales (Opcional)</Label>
                <Input id="notes" name="notes" placeholder="Ej: Dificultad para mantener atención" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Guardando..." : "Añadir Alumno"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
