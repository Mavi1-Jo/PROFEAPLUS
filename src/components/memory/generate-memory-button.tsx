"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, RefreshCw, CheckCircle } from "lucide-react";
import { generateStudentMemory, approveMemory } from "@/app/actions/memory";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";

export function GenerateMemoryButton({
  studentId,
  courseId,
  hasExistingMemory,
  draftMemoryId,
  onApproved,
}: {
  studentId: string;
  courseId: string;
  history?: Record<string, unknown>;
  hasExistingMemory: boolean;
  draftMemoryId?: string | null;
  onApproved?: () => void;
}) {
  const { isAuthenticated, isLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDraftId, setPendingDraftId] = useState<string | null>(draftMemoryId ?? null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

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

  const handleGenerate = async () => {
    if (!requireAuth()) return;
    setLoading(true);
    setPendingDraftId(null);

    const currentPayload = JSON.stringify({ studentId, courseId });
    if (!idempotencyKeyRef.current || lastPayloadRef.current !== currentPayload) {
      idempotencyKeyRef.current = crypto.randomUUID();
      lastPayloadRef.current = currentPayload;
    }
    const currentKey = idempotencyKeyRef.current;

    try {
      const result = await generateStudentMemory({ studentId, courseId, idempotencyKey: currentKey });
      if (result && "error" in result && typeof result.error === "string") {
        toast.error(result.error);
        return;
      }
      toast.success("La propuesta de memoria pedagógica quedó guardada como borrador para tu revisión.");
      idempotencyKeyRef.current = null;
      lastPayloadRef.current = null;
    } catch (err) {
      if (isAuthError(err)) {
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "No se pudo generar la memoria pedagógica. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenConfirm = () => {
    if (!requireAuth()) return;
    const targetId = pendingDraftId ?? draftMemoryId;
    if (!targetId) return;
    setConfirmOpen(true);
  };

  const handleConfirmApprove = async () => {
    if (loading) return;
    const targetId = pendingDraftId ?? draftMemoryId;
    if (!targetId) return;
    setLoading(true);
    try {
      await approveMemory(targetId);
      toast.success("La memoria pedagógica fue aprobada.");
      setPendingDraftId(null);
      setConfirmOpen(false);
      onApproved?.();
    } catch (err) {
      if (isAuthError(err)) {
        setConfirmOpen(false);
        setAuthDialogOpen(true);
        return;
      }
      toast.error(err instanceof Error ? err.message : "No se pudo aprobar la memoria. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const activeDraftId = pendingDraftId ?? draftMemoryId;

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="Memoria Pedagógica con IA"
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprobar memoria pedagógica</DialogTitle>
            <DialogDescription>
              ¿Confirmas que revisaste esta memoria y deseas aprobarla? Después de aprobarla no podrás editar su contenido.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose onClick={() => setConfirmOpen(false)}>
              <Button type="button" variant="outline" disabled={loading}>
                Seguir revisando
              </Button>
            </DialogClose>
            <Button
              type="button"
              onClick={handleConfirmApprove}
              disabled={loading}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Aprobando memoria...
                </>
              ) : (
                "Aprobar memoria"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex gap-2">
        {activeDraftId ? (
          <Button
            type="button"
            onClick={handleOpenConfirm}
            disabled={loading}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <CheckCircle className="w-4 h-4 mr-2" />
            )}
            Aprobar Borrador
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            variant={hasExistingMemory ? "outline" : "default"}
            className={hasExistingMemory ? "" : "bg-indigo-600 hover:bg-indigo-700 text-white"}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : hasExistingMemory ? (
              <RefreshCw className="w-4 h-4 mr-2" />
            ) : (
              <Sparkles className="w-4 h-4 mr-2" />
            )}
            {hasExistingMemory ? "Actualizar con IA" : "Generar con IA"}
          </Button>
        )}
      </div>
    </>
  );
}
