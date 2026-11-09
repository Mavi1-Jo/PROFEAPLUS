"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { updateCourse } from "@/app/actions/courses";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

type CourseForEdit = {
  id: string;
  name: string;
  level: string | null;
  school_name: string | null;
};

interface Props {
  course: CourseForEdit;
}

export function EditCourseModal({ course }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    try {
      const res = await updateCourse(course.id, formData);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Curso actualizado correctamente.");
        setOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Error al actualizar el curso.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
          title="Editar curso"
          aria-label="Editar curso"
          onClick={(e) => e.stopPropagation()}
        >
          <Pencil className="w-3.5 h-3.5" />
        </Button>
      } />
      <DialogContent>
        <form action={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Editar curso</DialogTitle>
            <DialogDescription>Modifica los datos del curso.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-course-name">Nombre del Curso</Label>
              <Input
                id="edit-course-name"
                name="name"
                defaultValue={course.name}
                placeholder="Ej: Lenguaje y Comunicación"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-course-level">Nivel (Opcional)</Label>
              <Input
                id="edit-course-level"
                name="level"
                defaultValue={course.level ?? ""}
                placeholder="Ej: 5° Básico"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-course-school">Colegio (Opcional)</Label>
              <Input
                id="edit-course-school"
                name="school_name"
                defaultValue={course.school_name ?? ""}
                placeholder="Ej: Colegio San Mateo"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Guardando..." : "Guardar cambios"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
