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
  courseId: string;
}

export function NewStudentModal({ courseId }: Props) {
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

  function handleOpenChange(v: boolean) {
    if (v && !requireAuth()) return;
    setOpen(v);
  }

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    try {
      const res = await createStudent(courseId, formData);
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
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            Añadir Alumno
          </Button>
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
