"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createCourse } from "@/app/actions/courses";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

export function NewCourseModal() {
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
      const res = await createCourse(formData);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Curso creado exitosamente");
        setOpen(false);
      }
    } catch (e) {
      if (isAuthError(e)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error("Error al crear el curso");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} featureName="crear cursos" />
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger render={
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            Añadir Curso
          </Button>
        }/>
        <DialogContent>
          <form action={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Añadir Nuevo Curso</DialogTitle>
              <DialogDescription>
                Ingresa los detalles básicos para crear tu curso.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre del Curso</Label>
                <Input id="name" name="name" placeholder="Ej: Lenguaje y Comunicación" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="level">Nivel (Opcional)</Label>
                <Input id="level" name="level" placeholder="Ej: 5° Básico" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="school_name">Colegio (Opcional)</Label>
                <Input id="school_name" name="school_name" placeholder="Ej: Colegio San Mateo" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Guardando..." : "Guardar Curso"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
