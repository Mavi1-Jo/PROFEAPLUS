"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, X, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateTestPrepDocument } from "@/app/actions/test-prep";
import type { TestPrepDocument, TestPrepDifficulty } from "@/app/actions/test-prep";
import { QUESTION_TYPE_LABELS, DIFFICULTY_LABELS } from "./test-prep-status-badge";

const QUESTION_TYPE_KEYS = [
  "alternatives", "true_false", "matching", "fill_blank",
  "short_answer", "long_answer", "problem_solving", "calculation",
  "reading_comprehension", "case_analysis", "mixed",
] as const;

interface TestPrepDocumentEditFormProps {
  doc: TestPrepDocument;
}

export function TestPrepDocumentEditForm({ doc }: TestPrepDocumentEditFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const [title, setTitle] = useState(doc.title);
  const [subject, setSubject] = useState(doc.subject);
  const [level, setLevel] = useState(doc.level ?? "");
  const [contentsText, setContentsText] = useState(doc.contents_text ?? "");
  const [objectiveText, setObjectiveText] = useState(doc.objective_text ?? "");
  const [questionTypes, setQuestionTypes] = useState<string[]>(doc.question_types ?? ["alternatives"]);
  const [difficulty, setDifficulty] = useState<TestPrepDifficulty>(doc.difficulty);
  const [includeAnswers, setIncludeAnswers] = useState(doc.include_answers);
  const [totalQuestions, setTotalQuestions] = useState(doc.total_questions?.toString() ?? "");
  const [totalPoints, setTotalPoints] = useState(doc.total_points?.toString() ?? "");

  const canEdit = doc.status !== "archived" && doc.status !== "published";

  function toggleQuestionType(type: string) {
    setQuestionTypes((prev) => {
      if (prev.includes(type)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== type);
      }
      return [...prev, type];
    });
  }

  function handleCancel() {
    setTitle(doc.title);
    setSubject(doc.subject);
    setLevel(doc.level ?? "");
    setContentsText(doc.contents_text ?? "");
    setObjectiveText(doc.objective_text ?? "");
    setQuestionTypes(doc.question_types ?? ["alternatives"]);
    setDifficulty(doc.difficulty);
    setIncludeAnswers(doc.include_answers);
    setTotalQuestions(doc.total_questions?.toString() ?? "");
    setTotalPoints(doc.total_points?.toString() ?? "");
    setClientError(null);
    setIsOpen(false);
  }

  function handleSave() {
    setClientError(null);
    if (!title.trim() || title.trim().length < 3) {
      setClientError("El título debe tener al menos 3 caracteres.");
      return;
    }
    if (title.trim().length > 160) {
      setClientError("El título no puede superar 160 caracteres.");
      return;
    }
    if (!subject.trim() || subject.trim().length < 2) {
      setClientError("La asignatura debe tener al menos 2 caracteres.");
      return;
    }
    const qNum = totalQuestions ? parseInt(totalQuestions, 10) : null;
    if (qNum !== null && (isNaN(qNum) || qNum < 1 || qNum > 80)) {
      setClientError("El número de preguntas debe estar entre 1 y 80.");
      return;
    }
    const pNum = totalPoints ? parseInt(totalPoints, 10) : null;
    if (pNum !== null && (isNaN(pNum) || pNum < 1 || pNum > 200)) {
      setClientError("El puntaje total debe estar entre 1 y 200.");
      return;
    }

    startTransition(async () => {
      const result = await updateTestPrepDocument(doc.id, {
        title: title.trim(),
        subject: subject.trim(),
        level: level.trim() || null,
        contents_text: contentsText.trim() || null,
        objective_text: objectiveText.trim() || null,
        question_types: questionTypes,
        difficulty,
        include_answers: includeAnswers,
        total_questions: qNum,
        total_points: pNum,
      });

      if (!result.ok) {
        setClientError(result.error);
        return;
      }

      toast.success("Material actualizado.");
      setIsOpen(false);
      router.refresh();
    });
  }

  if (!canEdit) return null;

  return (
    <div className="border rounded-xl bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/30 transition-colors"
        disabled={isPending}
      >
        <span className="text-sm font-medium flex items-center gap-1.5">
          <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
          Editar información del material
        </span>
        <X className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "" : "rotate-45"}`} />
      </button>

      {isOpen && (
        <div className="border-t p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-title" className="text-xs font-medium">
                Título <span className="text-destructive">*</span>
              </Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-9 text-sm"
                disabled={isPending}
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-subject" className="text-xs font-medium">
                Asignatura <span className="text-destructive">*</span>
              </Label>
              <Input
                id="edit-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-9 text-sm"
                disabled={isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-level" className="text-xs font-medium">Nivel / Grado</Label>
              <Input
                id="edit-level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                placeholder="Ej: 6° Básico"
                className="h-9 text-sm"
                disabled={isPending}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-contents" className="text-xs font-medium">Contenidos</Label>
            <Textarea
              id="edit-contents"
              value={contentsText}
              onChange={(e) => setContentsText(e.target.value)}
              className="text-sm min-h-[80px] resize-y"
              disabled={isPending}
              maxLength={6000}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-objective" className="text-xs font-medium">Objetivo</Label>
            <Textarea
              id="edit-objective"
              value={objectiveText}
              onChange={(e) => setObjectiveText(e.target.value)}
              className="text-sm min-h-[60px] resize-y"
              disabled={isPending}
              maxLength={2000}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium">Tipos de preguntas</Label>
            <div className="flex flex-wrap gap-1.5">
              {QUESTION_TYPE_KEYS.map((type) => {
                const selected = questionTypes.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleQuestionType(type)}
                    disabled={isPending}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      selected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background border-border text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {QUESTION_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Dificultad</Label>
              <div className="flex gap-2">
                {(["easy", "mixed", "hard"] as TestPrepDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    disabled={isPending}
                    className={`flex-1 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      difficulty === d
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-muted-foreground hover:border-primary/30"
                    }`}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-total-q" className="text-xs font-medium">N° preguntas</Label>
              <Input
                id="edit-total-q"
                type="number"
                min={1}
                max={80}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(e.target.value)}
                className="h-9 text-sm"
                disabled={isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-total-p" className="text-xs font-medium">Puntaje</Label>
              <Input
                id="edit-total-p"
                type="number"
                min={1}
                max={200}
                value={totalPoints}
                onChange={(e) => setTotalPoints(e.target.value)}
                className="h-9 text-sm"
                disabled={isPending}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-2.5">
            <span className="text-xs font-medium">Incluir respuestas</span>
            <button
              type="button"
              onClick={() => setIncludeAnswers(!includeAnswers)}
              disabled={isPending}
              className={`relative w-9 h-5 rounded-full transition-colors ${
                includeAnswers ? "bg-primary" : "bg-muted-foreground/30"
              }`}
            >
              <span
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  includeAnswers ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {clientError && (
            <p className="text-xs text-destructive font-medium">{clientError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1 border-t">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCancel}
              disabled={isPending}
              className="h-8 text-xs"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isPending}
              className="h-8 text-xs"
            >
              <Save className="w-3.5 h-3.5 mr-1" />
              {isPending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
