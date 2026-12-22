"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { createManualQualityCheck } from "@/app/actions/quality-checks";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";

interface QualityCheckFormProps {
  courses?: { id: string; name: string }[];
}

const SOURCE_TYPES = [
  { value: "custom", label: "Texto personalizado" },
  { value: "message", label: "Comunicación a apoderado" },
  { value: "reinforcement", label: "Sugerencia de reforzamiento" },
  { value: "resource", label: "Recurso pedagógico" },
  { value: "question", label: "Pregunta de evaluación" },
  { value: "weekly_summary", label: "Resumen semanal" },
];

export function QualityCheckForm({ courses = [] }: QualityCheckFormProps) {
  const router = useRouter();
  // Misma clave al reintentar el mismo texto, para no contar el uso dos veces.
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);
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
      const payload = JSON.stringify([...formData.entries()]);
      if (!idempotencyKeyRef.current || lastPayloadRef.current !== payload) {
        idempotencyKeyRef.current = crypto.randomUUID();
        lastPayloadRef.current = payload;
      }
      formData.set("idempotency_key", idempotencyKeyRef.current);
      const result = await createManualQualityCheck(formData);
      if ("error" in result && result.error) {
        toast.error(result.error as string);
        return;
      }
      toast.success("Revisión completada");
      idempotencyKeyRef.current = null;
      (e.target as HTMLFormElement).reset();
      setOpen(false);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Error al revisar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="revisar textos pedagógicos"
      />
      <div className="border rounded-lg bg-card">
        <button
          type="button"
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-accent/50 transition-colors rounded-lg"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            Revisar texto con IA
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {open && (
          <form onSubmit={handleSubmit} className="px-4 pb-4 space-y-3 border-t">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="qc-title" className="text-xs">Título de la revisión *</Label>
                <Input
                  id="qc-title"
                  name="title"
                  required
                  placeholder="Ej: Comunicación citación apoderados"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qc-source-type" className="text-xs">Tipo de texto</Label>
                <select
                  id="qc-source-type"
                  name="source_type"
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {SOURCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              {courses.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="qc-course" className="text-xs">Curso (opcional)</Label>
                  <select
                    id="qc-course"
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
            </div>
            <div className="space-y-1">
              <Label htmlFor="qc-context" className="text-xs">Contexto adicional (opcional)</Label>
              <Input
                id="qc-context"
                name="context_text"
                placeholder="Ej: Comunicado para citación por inasistencias, 6to Básico"
                className="h-9 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="qc-text" className="text-xs">Texto a revisar *</Label>
              <textarea
                id="qc-text"
                name="original_text"
                required
                rows={6}
                placeholder="Pega aquí el texto que quieres revisar: un mensaje, recurso, pregunta, sugerencia..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Revisando...</>
                ) : (
                  <><ShieldCheck className="w-4 h-4" /> Revisar con IA</>
                )}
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
