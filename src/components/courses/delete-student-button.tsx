"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteStudent } from "@/app/actions/students";
import { Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  studentId: string;
  studentName: string;
  triggerClassName?: string;
}

export function DeleteStudentButton({ studentId, studentName, triggerClassName }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    const confirmed = window.confirm(
      `¿Eliminar a "${studentName}"?\n\nEsta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setLoading(true);
    try {
      const res = await deleteStudent(studentId);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Estudiante eliminado correctamente.");
        router.refresh();
      }
    } catch {
      toast.error("Error al eliminar el estudiante.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      size="icon"
      variant="ghost"
      className={triggerClassName ?? "h-7 w-7 text-muted-foreground hover:text-destructive"}
      title="Eliminar estudiante"
      aria-label="Eliminar estudiante"
      onClick={handleDelete}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Trash2 className="w-3.5 h-3.5" />
      )}
    </Button>
  );
}
