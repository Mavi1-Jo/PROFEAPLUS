"use client";
import { getFriendlyAiErrorMessage } from '@/lib/ai-error-messages';


import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateTestPrepQuestion } from "@/app/actions/test-prep";
import type { TestPrepQuestion } from "@/app/actions/test-prep";

interface TestPrepQuestionEditFormProps {
  question: TestPrepQuestion;
  onDone: () => void;
  onCancel: () => void;
}

export function TestPrepQuestionEditForm({
  question,
  onDone,
  onCancel,
}: TestPrepQuestionEditFormProps) {
  const [isPending, startTransition] = useTransition();
  const [questionText, setQuestionText] = useState(question.question_text);
  const [correctAnswer, setCorrectAnswer] = useState(question.correct_answer ?? "");
  const [explanation, setExplanation] = useState(question.explanation ?? "");
  const [calculationSteps, setCalculationSteps] = useState(question.calculation_steps ?? "");
  const [points, setPoints] = useState(String(question.points ?? 1));

  function handleSave() {
    const p = parseFloat(points);
    if (isNaN(p) || p < 0 || p > 20) {
      toast.error("El puntaje debe estar entre 0 y 20.");
      return;
    }
    if (!questionText.trim()) {
      toast.error("El texto de la pregunta no puede estar vacío.");
      return;
    }
    if (!correctAnswer.trim()) {
      toast.error("La respuesta correcta no puede estar vacía.");
      return;
    }

    startTransition(async () => {
      const result = await updateTestPrepQuestion(question.id, {
        question_text: questionText,
        correct_answer: correctAnswer,
        explanation,
        calculation_steps: calculationSteps.trim() || null,
        points: p,
      });
      if (!result.ok) {
        toast.error(getFriendlyAiErrorMessage(result.error));
        return;
      }
      toast.success("Pregunta actualizada.");
      onDone();
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-foreground">
        Editar pregunta {question.question_number}
        <span className="ml-1 font-normal text-muted-foreground">· Guardado manual</span>
      </p>

      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Texto de la pregunta</label>
        <textarea
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          rows={3}
          maxLength={3000}
          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 resize-y focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Respuesta correcta</label>
        <textarea
          value={correctAnswer}
          onChange={(e) => setCorrectAnswer(e.target.value)}
          rows={2}
          maxLength={2000}
          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 resize-y focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Explicación</label>
        <textarea
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          rows={2}
          maxLength={3000}
          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 resize-y focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {(question.calculation_steps !== null || question.question_type === "calculation" || question.question_type === "problem_solving") && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Pasos de cálculo (opcional)</label>
          <textarea
            value={calculationSteps}
            onChange={(e) => setCalculationSteps(e.target.value)}
            rows={3}
            maxLength={3000}
            placeholder="Dejar vacío para omitir"
            className="w-full text-sm font-mono rounded-md border border-input bg-background px-3 py-2 resize-y focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      )}

      <div className="space-y-1 w-28">
        <label className="text-xs text-muted-foreground">Puntaje</label>
        <input
          type="number"
          value={points}
          onChange={(e) => setPoints(e.target.value)}
          min={0}
          max={20}
          step={0.5}
          className="w-full text-sm rounded-md border border-input bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={handleSave}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 transition-colors"
        >
          {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Guardar cambios
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isPending}
          className="px-3 py-1.5 rounded-md border text-sm text-foreground hover:bg-muted/50 disabled:opacity-60 transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
