"use client";

import { useState } from "react";
import {
  ListChecks,
  Sparkles,
  Info,
  Eye,
  EyeOff,
} from "lucide-react";
import type {
  TestPrepQuestion,
  TestPrepBlueprint,
  TestPrepCreditMode,
  TestPrepDocumentStatus,
} from "@/app/actions/test-prep";
import { TestPrepGenerateQuestionsButton } from "./test-prep-generate-questions-button";
import { TestPrepManualQuestionsButton } from "./test-prep-manual-questions-button";
import { TestPrepQuestionCard } from "./test-prep-question-card";

interface TestPrepQuestionsPanelProps {
  documentId: string;
  creditMode: TestPrepCreditMode;
  status: TestPrepDocumentStatus;
  blueprint: TestPrepBlueprint | null;
  questions: TestPrepQuestion[];
}

export function TestPrepQuestionsPanel({
  documentId,
  creditMode,
  status,
  blueprint,
  questions,
}: TestPrepQuestionsPanelProps) {
  const canGenerate =
    status !== "archived" &&
    status !== "published" &&
    !!blueprint &&
    ["blueprint_ready", "generated", "reviewed"].includes(status);

  const hasQuestions = questions.length > 0;
  const [showAnswers, setShowAnswers] = useState(true);

  // Group questions by section_label
  const sections: { label: string | null; questions: TestPrepQuestion[] }[] = [];
  for (const q of questions) {
    const label = q.section_label ?? null;
    const existing = sections.find((s) => s.label === label);
    if (existing) {
      existing.questions.push(q);
    } else {
      sections.push({ label, questions: [q] });
    }
  }

  const totalPoints = questions.reduce((s, q) => s + (q.points ?? 0), 0);

  // ── No blueprint yet ──────────────────────────────────────────────────────
  if (!blueprint) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <ListChecks className="w-4 h-4" />
          Preguntas finales
        </h2>
        <div className="border rounded-xl bg-muted/20 p-5 text-center space-y-2">
          <ListChecks className="w-8 h-8 text-muted-foreground/30 mx-auto" />
          <p className="text-sm font-medium text-foreground">Sin estructura todavía</p>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            Primero genera o guarda una estructura del material.
          </p>
        </div>
      </section>
    );
  }

  // ── No questions yet ──────────────────────────────────────────────────────
  if (!hasQuestions) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <ListChecks className="w-4 h-4" />
          Preguntas finales
        </h2>

        <div className="border rounded-xl bg-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Preguntas finales con IA</p>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-lg">
                Cuando la estructura esté lista, Profe A+ puede generar las preguntas finales
                con respuestas explicadas al final del documento.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] text-muted-foreground">
              Esta acción usa Créditos IA. Editar manualmente las preguntas después no consume créditos.
            </p>
          </div>

          {canGenerate ? (
            <div className="space-y-3">
              <TestPrepGenerateQuestionsButton
                documentId={documentId}
                defaultMode={creditMode}
                hasExistingQuestions={false}
              />
              <TestPrepManualQuestionsButton
                documentId={documentId}
                hasExistingQuestions={false}
              />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {status === "archived" || status === "published"
                ? "Este material no puede modificarse en su estado actual."
                : "Genera o guarda una estructura del material antes de continuar."}
            </p>
          )}
        </div>
      </section>
    );
  }

  // ── Questions exist ───────────────────────────────────────────────────────
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <ListChecks className="w-4 h-4" />
          Preguntas finales
          <span className="font-normal text-muted-foreground">({questions.length})</span>
        </h2>
        <button
          type="button"
          onClick={() => setShowAnswers(!showAnswers)}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {showAnswers ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              Ocultar respuestas
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" />
              Ver respuestas
            </>
          )}
        </button>
      </div>

      <div className="border rounded-xl bg-card overflow-hidden">
        {/* Summary bar */}
        <div className="px-4 py-3 border-b bg-muted/20 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            <span className="font-medium text-foreground">{questions.length}</span> preguntas
          </span>
          <span>
            <span className="font-medium text-foreground">{totalPoints}</span> pts en total
          </span>
          <span>
            <span className="font-medium text-foreground">{sections.length}</span> sección
            {sections.length !== 1 ? "es" : ""}
          </span>
        </div>

        {/* Teacher note */}
        <div className="px-4 py-2.5 border-b bg-amber-50/50 dark:bg-amber-950/10 flex items-start gap-2">
          <Info className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-700 dark:text-amber-400">
            Las respuestas se muestran aquí para revisión docente. En la exportación futura, podrán ir al final del documento.
          </p>
        </div>

        {/* Questions grouped by section */}
        {sections.map((section, si) => (
          <div key={si}>
            {section.label && (
              <div className="px-4 py-2 bg-muted/30 border-b">
                <p className="text-xs font-semibold text-foreground">{section.label}</p>
              </div>
            )}
            <div className="divide-y">
              {section.questions.map((q) => (
                <TestPrepQuestionCard key={q.id} question={q} showAnswer={showAnswers} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Regenerate button */}
      {canGenerate && (
        <div className="border rounded-xl bg-card p-4 space-y-3">
          <p className="text-xs font-medium text-foreground">Regenerar preguntas</p>
          <p className="text-[11px] text-muted-foreground">
            Esto reemplazará las preguntas actuales. La edición manual no consume créditos.
          </p>
          <TestPrepGenerateQuestionsButton
            documentId={documentId}
            defaultMode={creditMode}
            hasExistingQuestions={true}
          />
        </div>
      )}
    </section>
  );
}
