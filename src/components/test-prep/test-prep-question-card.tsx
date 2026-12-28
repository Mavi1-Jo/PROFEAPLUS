"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteTestPrepQuestion } from "@/app/actions/test-prep";
import type { TestPrepQuestion } from "@/app/actions/test-prep";
import { QUESTION_TYPE_LABELS } from "./test-prep-status-badge";
import { TestPrepQuestionEditForm } from "./test-prep-question-edit-form";
import { hasAnswerMismatch } from "@/lib/test-prep-answer-check";

interface TestPrepQuestionCardProps {
  question: TestPrepQuestion;
  showAnswer: boolean;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Media",
  hard: "Difícil",
};

type OptionRow = { label?: string; text?: string };

function renderOptions(options: unknown): React.ReactNode {
  if (!Array.isArray(options) || options.length === 0) return null;
  return (
    <ul className="space-y-1 mt-1.5">
      {(options as OptionRow[]).map((opt, i) => (
        <li key={i} className="flex items-start gap-1.5 text-sm text-foreground">
          {opt.label && (
            <span className="font-medium text-muted-foreground shrink-0 w-5">{opt.label})</span>
          )}
          <span>{opt.text ?? String(opt)}</span>
        </li>
      ))}
    </ul>
  );
}

export function TestPrepQuestionCard({ question, showAnswer }: TestPrepQuestionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    if (!confirm("¿Eliminar esta pregunta? Esta acción no se puede deshacer.")) return;
    startTransition(async () => {
      const result = await deleteTestPrepQuestion(question.id);
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
      } else {
        toast.success("Pregunta eliminada.");
      }
    });
  }

  if (editing) {
    return (
      <div className="p-4">
        <TestPrepQuestionEditForm
          question={question}
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-2">
      {/* Header */}
      <div className="flex items-start gap-2">
        <span className="text-xs font-mono text-muted-foreground shrink-0 mt-0.5 w-6">
          {question.question_number}.
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-foreground leading-snug">{question.question_text}</p>

          {renderOptions(question.options)}

          {hasAnswerMismatch(question.question_type, question.options, question.correct_answer) && (
            <p role="alert" className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
              La respuesta correcta no coincide con ninguna alternativa. Revísala antes de usar la pregunta.
            </p>
          )}

          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5 text-[11px] text-muted-foreground">
            <span>{QUESTION_TYPE_LABELS[question.question_type] ?? question.question_type}</span>
            <span>{DIFFICULTY_LABELS[question.difficulty] ?? question.difficulty}</span>
            <span className="font-medium">
              {question.points} pt{question.points !== 1 ? "s" : ""}
            </span>
            {question.section_label && <span>· {question.section_label}</span>}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
            title="Editar pregunta"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isPending}
            className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
            title="Eliminar pregunta"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {showAnswer && (
            <button
              type="button"
              onClick={() => setExpanded(!expanded)}
              className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
              title={expanded ? "Ocultar respuesta" : "Ver respuesta"}
            >
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Answer / explanation (expanded) */}
      {showAnswer && expanded && (
        <div className="ml-8 space-y-2 border-t pt-2">
          {question.correct_answer && (
            <div className="rounded-md bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 px-3 py-2">
              <p className="text-[11px] font-medium text-green-700 dark:text-green-400 mb-0.5">
                Respuesta correcta
              </p>
              <p className="text-sm text-green-800 dark:text-green-300">{question.correct_answer}</p>
            </div>
          )}
          {question.explanation && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-medium text-muted-foreground">Explicación</p>
              <p className="text-xs text-foreground leading-relaxed">{question.explanation}</p>
            </div>
          )}
          {question.calculation_steps && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-medium text-muted-foreground">Pasos de cálculo</p>
              <pre className="text-xs text-foreground whitespace-pre-wrap font-mono leading-relaxed bg-muted/30 rounded p-2">
                {question.calculation_steps}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
