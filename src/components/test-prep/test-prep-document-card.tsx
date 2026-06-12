"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  FileQuestion,
  Calendar,
  BookOpen,
  ListChecks,
  Archive,
  Trash2,
  Copy,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  archiveTestPrepDocument,
  deleteTestPrepDocument,
  duplicateTestPrepDocument,
} from "@/app/actions/test-prep";
import type { TestPrepDocumentSummary } from "@/app/actions/test-prep";
import {
  TestPrepStatusBadge,
  SOURCE_LABELS,
  DIFFICULTY_LABELS,
  DIFFICULTY_COLORS,
} from "./test-prep-status-badge";

interface TestPrepDocumentCardProps {
  doc: TestPrepDocumentSummary;
}

export function TestPrepDocumentCard({ doc }: TestPrepDocumentCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  function handleDuplicate() {
    startTransition(async () => {
      const result = await duplicateTestPrepDocument(doc.id);
      if (result.ok) {
        toast.success("Material duplicado correctamente.");
        router.push(`/app/preparacion-pruebas/${result.data.id}`);
      } else {
        toast.error(getFriendlyAiErrorMessage(result.error));
      }
    });
  }

  function handleArchive() {
    startTransition(async () => {
      const result = await archiveTestPrepDocument(doc.id);
      if (result.ok) {
        toast.success("Material archivado.");
        router.refresh();
      } else {
        toast.error(getFriendlyAiErrorMessage(result.error));
      }
      setConfirmArchive(false);
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteTestPrepDocument(doc.id);
      if (result.ok) {
        toast.success("Material eliminado.");
        router.refresh();
      } else {
        toast.error(getFriendlyAiErrorMessage(result.error));
      }
      setConfirmDelete(false);
    });
  }

  const isArchived = doc.status === "archived";
  const difficultyColor = DIFFICULTY_COLORS[doc.difficulty ?? ""] ?? "";

  return (
    <div
      className={`border rounded-xl p-4 bg-card space-y-3 transition-colors ${
        isArchived
          ? "opacity-60 border-dashed"
          : "hover:border-primary/30"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <FileQuestion className="w-4 h-4 shrink-0 mt-0.5 text-primary/60" />
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug truncate">{doc.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {doc.subject}
                {doc.level ? ` · ${doc.level}` : ""}
              </p>
            </div>
          </div>
        </div>
        <TestPrepStatusBadge status={doc.status} />
      </div>

      {/* Meta */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <BookOpen className="w-3 h-3" />
          {SOURCE_LABELS[doc.source_type] ?? doc.source_type}
        </span>
        {doc.total_questions != null && doc.total_questions > 0 && (
          <span className="flex items-center gap-1">
            <ListChecks className="w-3 h-3" />
            {doc.total_questions} preguntas
          </span>
        )}
        {doc.difficulty && (
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${difficultyColor}`}>
            {DIFFICULTY_LABELS[doc.difficulty] ?? doc.difficulty}
          </span>
        )}
        <span className="flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {new Date(doc.updated_at).toLocaleDateString("es-CL", {
            day: "numeric",
            month: "short",
          })}
        </span>
        {doc.include_answers && (
          <span className="text-green-600 dark:text-green-400">✓ Respuestas incluidas</span>
        )}
      </div>

      {/* Confirm archive */}
      {confirmArchive && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 space-y-2">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ¿Archivar este material?
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-400">
            El material quedará archivado y no aparecerá en la biblioteca principal.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setConfirmArchive(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handleArchive}
              disabled={isPending}
            >
              {isPending ? "Archivando…" : "Sí, archivar"}
            </Button>
          </div>
        </div>
      )}

      {/* Confirm delete */}
      {confirmDelete && (
        <div className="rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3 space-y-2">
          <p className="text-xs font-medium text-red-800 dark:text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ¿Eliminar este material permanentemente?
          </p>
          <p className="text-xs text-red-700 dark:text-red-400">
            Se eliminará el documento y todas sus preguntas. Esta acción no se puede deshacer.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setConfirmDelete(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDelete}
              disabled={isPending}
            >
              {isPending ? "Eliminando…" : "Sí, eliminar"}
            </Button>
          </div>
        </div>
      )}

      {/* Actions */}
      {!confirmDelete && !confirmArchive && (
        <div className="flex items-center justify-between pt-1 border-t border-border/50">
          <Link
            href={`/app/preparacion-pruebas/${doc.id}`}
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
          >
            Ver detalle <ChevronRight className="w-3 h-3" />
          </Link>
          <div className="flex items-center gap-1">
            {(doc.status === "generated" || doc.status === "reviewed") && (
              <Link href={`/app/evaluaciones?from=test-prep&testPrepId=${doc.id}`}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-primary hover:text-primary/80 font-medium mr-1"
                  title="Crear evaluación"
                >
                  Crear evaluación
                </Button>
              </Link>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={handleDuplicate}
              disabled={isPending}
              title="Duplicar"
            >
              <Copy className="w-3.5 h-3.5" />
            </Button>
            {!isArchived && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => setConfirmArchive(true)}
                disabled={isPending}
                title="Archivar"
              >
                <Archive className="w-3.5 h-3.5" />
              </Button>
            )}
            {(isArchived || doc.status === "draft" || doc.status === "blueprint_ready") && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-red-500 hover:text-red-600"
                onClick={() => setConfirmDelete(true)}
                disabled={isPending}
                title="Eliminar"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
