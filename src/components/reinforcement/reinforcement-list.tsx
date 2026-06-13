"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Target, PlayCircle } from "lucide-react";
import Link from "next/link";
import {
  updateReinforcementSuggestionStatus,
  updateReinforcementTeacherNotes,
  deleteReinforcementSuggestion,
} from "@/app/actions/reinforcement";
import type { ReinforcementSuggestion } from "@/app/actions/reinforcement";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { ReinforcementListItem } from "./list/reinforcement-list-item";

interface ReinforcementListProps {
  suggestions: ReinforcementSuggestion[];
}

export function ReinforcementList({ suggestions }: ReinforcementListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesValue, setNotesValue] = useState("");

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

  async function handleStatusChange(id: string, status: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await updateReinforcementSuggestionStatus(id, status);
      // Removed exact STATUS_LABELS lookup as it was extracted to the list item
      // just default to status here to avoid re-declaring constants unnecessarily
      const displayStatus = status === "draft" ? "Borrador" : status === "reviewed" ? "Revisado" : status === "applied" ? "Aplicado" : status === "archived" ? "Archivado" : status;
      toast.success(`Estado actualizado a "${displayStatus}"`);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al actualizar estado");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleSaveNotes(id: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await updateReinforcementTeacherNotes(id, notesValue);
      toast.success("Notas guardadas");
      setEditingNotesId(null);
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al guardar notas");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete(id: string, title: string) {
    if (!requireAuth()) return;
    if (!confirm(`¿Eliminar la sugerencia "${title}"?`)) return;
    setLoadingId(id);
    try {
      await deleteReinforcementSuggestion(id);
      toast.success("Sugerencia eliminada");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingId(null);
    }
  }

  if (suggestions.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <Target className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <p className="text-sm font-medium text-foreground">Aún no hay planes de reforzamiento</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Genera un plan con IA a partir de las alertas y notas de tu curso, o créalo manualmente.
          El resultado es un borrador que puedes revisar y ajustar antes de aplicarlo.
        </p>
        <Link
          href="/app/demo-piloto"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <PlayCircle className="w-3.5 h-3.5" />
          Ver ejemplo en el demo piloto
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthRequiredDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        featureName="gestionar sugerencias de reforzamiento"
      />
      <div className="space-y-3">
        {suggestions.map((s) => (
          <ReinforcementListItem
            key={s.id}
            suggestion={s}
            loadingId={loadingId}
            expandedId={expandedId}
            editingNotesId={editingNotesId}
            notesValue={notesValue}
            onStatusChange={handleStatusChange}
            onDelete={handleDelete}
            onSaveNotes={handleSaveNotes}
            onSetExpandedId={setExpandedId}
            onSetEditingNotesId={setEditingNotesId}
            onSetNotesValue={setNotesValue}
            requireAuth={requireAuth}
          />
        ))}
      </div>
    </>
  );
}
