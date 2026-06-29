"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Archive, Trash2, BookOpenCheck, Sparkles, Clock, PlayCircle } from "lucide-react";
import Link from "next/link";
import { archiveQuestionBankItem, deleteQuestionBankItem } from "@/app/actions/question-bank";
import type { QuestionBankItem } from "@/app/actions/question-bank";
import { useAuth } from "@/hooks/use-auth";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { isAuthError } from "@/lib/auth-errors";
import { QualityCheckInlineButton } from "@/components/quality-checks/quality-check-inline-button";

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Media",
  hard: "Difícil",
};

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "bg-green-100 text-green-700",
  medium: "bg-amber-100 text-amber-700",
  hard: "bg-red-100 text-red-700",
};

const TYPE_LABELS: Record<string, string> = {
  open: "Abierta",
  multiple_choice: "Opción múltiple",
  true_false: "V/F",
  short_answer: "Respuesta breve",
  essay: "Desarrollo",
  other: "Otra",
};

interface QuestionBankListProps {
  items: QuestionBankItem[];
}

export function QuestionBankList({ items }: QuestionBankListProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  async function handleArchive(id: string) {
    if (!requireAuth()) return;
    setLoadingId(id);
    try {
      await archiveQuestionBankItem(id);
      toast.success("Pregunta archivada");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al archivar");
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete(id: string, questionText: string) {
    if (!requireAuth()) return;
    const preview = questionText.length > 60 ? questionText.slice(0, 60) + "..." : questionText;
    if (!confirm(`¿Eliminar esta pregunta?\n\n"${preview}"`)) return;
    setLoadingId(id);
    try {
      await deleteQuestionBankItem(id);
      toast.success("Pregunta eliminada");
      router.refresh();
    } catch (err) {
      if (isAuthError(err)) { setAuthDialogOpen(true); return; }
      toast.error(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setLoadingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <BookOpenCheck className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <p className="text-sm font-medium text-foreground">Aún no tienes preguntas en el banco</p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Agrega una manualmente con el formulario de arriba o genera preguntas con IA a partir de tus objetivos de aprendizaje.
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
        featureName="gestionar banco de preguntas"
      />
      <div className="space-y-3">
        {items.map((item) => {
          const expanded = expandedId === item.id;
          return (
            <div key={item.id} className="border rounded-lg p-4 bg-card space-y-2" data-testid="ai-smoke-result">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <BookOpenCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-snug">
                      {item.question_text.length > 120 && !expanded
                        ? item.question_text.slice(0, 120) + "..."
                        : item.question_text}
                    </p>
                    {item.question_text.length > 120 && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : item.id)}
                        className="text-xs text-primary underline mt-0.5"
                      >
                        {expanded ? "Ver menos" : "Ver más"}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <QualityCheckInlineButton sourceType="question" sourceId={item.id} label="Revisar" />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-muted-foreground"
                    disabled={loadingId === item.id}
                    onClick={() => handleArchive(item.id)}
                    title="Archivar"
                  >
                    <Archive className="w-3 h-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 text-red-500 hover:text-red-600 hover:bg-red-50"
                    disabled={loadingId === item.id}
                    onClick={() => handleDelete(item.id, item.question_text)}
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                {item.difficulty && (
                  <span className={`px-2 py-0.5 rounded-full font-medium ${DIFFICULTY_COLORS[item.difficulty] ?? "bg-gray-100 text-gray-600"}`}>
                    {DIFFICULTY_LABELS[item.difficulty] ?? item.difficulty}
                  </span>
                )}
                {item.question_type && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">
                    {TYPE_LABELS[item.question_type] ?? item.question_type}
                  </span>
                )}
                {item.source_type === "ai" && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> IA
                  </span>
                )}
                {item.subject && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{item.subject}</span>
                )}
                {item.level && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{item.level}</span>
                )}
                {item.learning_objective && (
                  <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">{item.learning_objective}</span>
                )}
                {item.tags.map((tag) => (
                  <span key={tag} className="px-2 py-0.5 rounded bg-muted text-muted-foreground">#{tag}</span>
                ))}
              </div>

              {expanded && item.answer_key && (
                <div className="mt-2 p-3 bg-muted/50 rounded-md text-xs space-y-1">
                  <p className="font-medium text-foreground">Respuesta esperada:</p>
                  <p className="text-muted-foreground whitespace-pre-wrap">{item.answer_key}</p>
                  {item.explanation && (
                    <>
                      <p className="font-medium text-foreground mt-2">Explicación:</p>
                      <p className="text-muted-foreground whitespace-pre-wrap">{item.explanation}</p>
                    </>
                  )}
                </div>
              )}

              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(item.created_at).toLocaleDateString("es-CL")}
                {(item.courses as { name: string } | null) && (
                  <> · {(item.courses as { name: string }).name}</>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}
