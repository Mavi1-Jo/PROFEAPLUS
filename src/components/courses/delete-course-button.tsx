"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteCourse } from "@/app/actions/courses";
import { Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  courseId: string;
  courseName: string;
}

export function DeleteCourseButton({ courseId, courseName }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();

    const confirmed = window.confirm(
      `¿Eliminar el curso "${courseName}"?\n\nEsta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setLoading(true);
    try {
      const res = await deleteCourse(courseId);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success("Curso eliminado correctamente.");
        router.refresh();
      }
    } catch {
      toast.error("Error al eliminar el curso.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      size="icon"
      variant="ghost"
      className="h-7 w-7 text-muted-foreground hover:text-destructive"
      title="Eliminar curso"
      aria-label="Eliminar curso"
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
