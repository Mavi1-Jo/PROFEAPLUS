"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { createManualInstitutionalDocument, InstitutionalDocumentType } from "@/app/actions/institutional-documents";
import { isAuthError } from "@/lib/auth-errors";

interface InstitutionalDocumentFormProps {
  courses: { id: string; name: string }[];
}

const DOCUMENT_TYPES: { value: InstitutionalDocumentType; label: string }[] = [
  { value: "utp_report", label: "Informe UTP / Coordinación" },
  { value: "course_report", label: "Informe de Curso" },
  { value: "student_report", label: "Informe Individual" },
  { value: "meeting_minutes", label: "Acta de Reunión" },
  { value: "support_plan", label: "Plan de Apoyo" },
  { value: "alerts_followup", label: "Seguimiento de Alertas" },
  { value: "weekly_institutional_summary", label: "Resumen Institucional" },
  { value: "evaluation_report", label: "Informe de Evaluación" },
  { value: "internal_communication", label: "Comunicación Interna" },
  { value: "custom", label: "Documento Libre" },
];

export function InstitutionalDocumentForm({ courses }: InstitutionalDocumentFormProps) {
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

  function handleOpenChange(newOpen: boolean) {
    if (newOpen && !requireAuth()) return;
    setOpen(newOpen);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    
    try {
      const formData = new FormData(e.currentTarget);
      const courseId = formData.get("course_id") as string;
      if (courseId === "none") {
        formData.delete("course_id"); // Ensure it's not sent as "none"
      }

      await createManualInstitutionalDocument(formData);
      toast.success("Documento creado exitosamente");
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
      } else {
        toast.error(err instanceof Error ? err.message : "Error al crear el documento");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="crear documentos manuales"
      />

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger>
          <div className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 gap-2">
            <Plus className="w-4 h-4" />
            Redactar Manualmente
          </div>
        </DialogTrigger>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Redactar Documento Institucional</DialogTitle>
            <DialogDescription>
              Crea un borrador formal desde cero sin asistencia de IA.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de documento *</Label>
                <Select name="document_type" required>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Curso (opcional)</Label>
                <Select name="course_id" defaultValue="none">
                  <SelectTrigger>
                    <SelectValue placeholder="Ninguno" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General / Ninguno</SelectItem>
                    {courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Título *</Label>
              <Input name="title" required placeholder="Título formal del documento" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Objetivo</Label>
                <Input name="objective" placeholder="Ej. Informar rendimiento" />
              </div>
              <div className="space-y-2">
                <Label>Audiencia</Label>
                <Input name="audience" placeholder="Ej. Apoderados" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Contenido (Markdown) *</Label>
              <Textarea
                name="content_md"
                required
                placeholder="# Encabezado&#10;Escribe aquí el contenido del documento..."
                rows={10}
                className="font-mono text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label>Notas del docente (privado)</Label>
              <Input name="teacher_notes" placeholder="Notas sobre el envío, fechas límite..." />
            </div>

            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  "Guardar Borrador"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
