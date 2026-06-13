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
import { updateStudent } from "@/app/actions/students";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

type StudentForEdit = {
  id: string;
  first_name: string;
  last_name: string | null;
  notes: string | null;
};

interface Props {
  student: StudentForEdit;
  triggerClassName?: string;
}

export function EditStudentModal({ student, triggerClassName }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    try {
      const res = await updateStudent(student.id, formData);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Estudiante actualizado correctamente.");
        setOpen(false);
        router.refresh();
      }
    } catch {
      toast.error("Error al actualizar el estudiante.");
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
          className={triggerClassName ?? "h-7 w-7 text-muted-foreground hover:text-foreground"}
          title="Editar estudiante"
          aria-label="Editar estudiante"
        >
          <Pencil className="w-3.5 h-3.5" />
        </Button>
      } />
      <DialogContent>
        <form action={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Editar estudiante</DialogTitle>
            <DialogDescription>
              Modifica los datos del estudiante.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-student-first-name">Nombres</Label>
              <Input
                id="edit-student-first-name"
                name="first_name"
                defaultValue={student.first_name}
                placeholder="Ej: Martina"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-student-last-name">Inicial del Apellido (Opcional)</Label>
              <Input
                id="edit-student-last-name"
                name="last_name"
                defaultValue={student.last_name ?? ""}
                placeholder="Ej: L."
                maxLength={2}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-student-notes">Notas Iniciales (Opcional)</Label>
              <Input
                id="edit-student-notes"
                name="notes"
                defaultValue={student.notes ?? ""}
                placeholder="Ej: Dificultad para mantener atención"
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
