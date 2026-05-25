"use client";

import {
  BookMarked,
  ListChecks,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
} from "lucide-react";
import { useState } from "react";
import type { TestPrepBlueprint, TestPrepCreditMode, TestPrepDocumentStatus } from "@/app/actions/test-prep";
import { QUESTION_TYPE_LABELS, DIFFICULTY_LABELS } from "./test-prep-status-badge";
import { TestPrepBlueprintGenerateButton } from "./test-prep-blueprint-generate-button";
import { TestPrepBlueprintEditor } from "./test-prep-blueprint-editor";
import { TestPrepManualBlueprintButton } from "./test-prep-manual-blueprint-button";

const DIFFICULTY_SECTION_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Media",
  hard: "Difícil",
};

interface TestPrepBlueprintPanelProps {
  documentId: string;
  creditMode: TestPrepCreditMode;
  status: TestPrepDocumentStatus;
  blueprint: TestPrepBlueprint | null;
}

export function TestPrepBlueprintPanel({
  documentId,
  creditMode,
  status,
  blueprint,
}: TestPrepBlueprintPanelProps) {
  const canGenerate = status !== "archived" && status !== "published";
  const [sectionsExpanded, setSectionsExpanded] = useState(false);

  // ── No blueprint yet ───────────────────────────────────────────────────────
  if (!blueprint) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <BookMarked className="w-4 h-4" />
          Estructura del material
        </h2>

        <div className="border rounded-xl bg-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                Estructura IA del material
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-lg">
                Antes de generar las preguntas finales, Profe A+ puede sugerir una estructura editable: secciones, tipos de preguntas, cantidad, habilidades y plan de respuestas.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] text-muted-foreground">
              Guardar o editar manualmente no consume créditos. Solo la generación con IA descuenta créditos.
            </p>
          </div>

          {canGenerate && (
            <div className="space-y-2">
              <TestPrepBlueprintGenerateButton
                documentId={documentId}
                defaultMode={creditMode}
              />
              <TestPrepManualBlueprintButton documentId={documentId} />
            </div>
          )}

          {!canGenerate && (
            <p className="text-xs text-muted-foreground">
              Este material no puede modificarse en su estado actual.
            </p>
          )}
        </div>
      </section>
    );
  }

  // ── Blueprint exists ───────────────────────────────────────────────────────
  const totalPoints = blueprint.sections.reduce(
    (sum, s) => sum + s.question_count * s.points_per_question,
    0
  );

  const visibleSections = sectionsExpanded
    ? blueprint.sections
    : blueprint.sections.slice(0, 3);

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
        <BookMarked className="w-4 h-4" />
        Estructura del material
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          ({blueprint.sections.length} sección{blueprint.sections.length !== 1 ? "es" : ""})
        </span>
      </h2>

      <div className="border rounded-xl bg-card p-4 space-y-4">
        {/* Summary row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="text-muted-foreground">Preguntas sugeridas</p>
            <p className="font-semibold text-foreground text-base">
              {blueprint.estimated_total_questions}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-muted-foreground">Puntaje total</p>
            <p className="font-semibold text-foreground text-base">
              {blueprint.estimated_total_points ?? totalPoints} pts
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-muted-foreground">Dificultad</p>
            <p className="font-semibold text-foreground">
              {DIFFICULTY_LABELS[blueprint.difficulty] ?? blueprint.difficulty}
            </p>
          </div>
          {blueprint.recommended_duration_minutes && (
            <div className="space-y-0.5">
              <p className="text-muted-foreground">Duración estimada</p>
              <p className="font-semibold text-foreground">
                {blueprint.recommended_duration_minutes} min
              </p>
            </div>
          )}
        </div>

        {/* Material goal */}
        {blueprint.material_goal && (
          <div className="rounded-lg bg-muted/30 px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground mb-0.5">
              Objetivo del material
            </p>
            <p className="text-xs text-foreground">{blueprint.material_goal}</p>
          </div>
        )}

        {/* Sections */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5" />
            Secciones
          </p>
          <div className="space-y-2">
            {visibleSections.map((section) => (
              <div
                key={section.section_id}
                className="border rounded-lg p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold">{section.title}</p>
                  <span className="shrink-0 text-[10px] text-muted-foreground border rounded-full px-1.5 py-0.5">
                    {section.question_count} preg. · {section.question_count * section.points_per_question} pts
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span>{QUESTION_TYPE_LABELS[section.question_type] ?? section.question_type}</span>
                  <span>{DIFFICULTY_SECTION_LABELS[section.difficulty] ?? section.difficulty}</span>
                  {section.topic && <span>Tema: {section.topic}</span>}
                </div>
                {section.skill && (
                  <p className="text-[11px] text-muted-foreground">
                    Habilidad: {section.skill}
                  </p>
                )}
                {section.instructions && (
                  <p className="text-[11px] text-muted-foreground italic">
                    &ldquo;{section.instructions}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>

          {blueprint.sections.length > 3 && (
            <button
              type="button"
              onClick={() => setSectionsExpanded(!sectionsExpanded)}
              className="flex items-center gap-1 text-xs text-primary hover:underline"
            >
              {sectionsExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Ver menos
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Ver {blueprint.sections.length - 3} sección{blueprint.sections.length - 3 !== 1 ? "es" : ""} más
                </>
              )}
            </button>
          )}
        </div>

        {/* Answer key plan */}
        <div className="border-t pt-3 space-y-1.5">
          <p className="text-xs font-medium text-foreground">Plan de respuestas</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span>
              {blueprint.answer_key_plan.include_answer_key
                ? "✓ Clave de respuestas incluida"
                : "Sin clave de respuestas"}
            </span>
            <span>
              Explicaciones:{" "}
              {blueprint.answer_key_plan.explanation_level === "brief"
                ? "breves"
                : blueprint.answer_key_plan.explanation_level === "detailed"
                ? "detalladas"
                : "claras"}
            </span>
            {blueprint.answer_key_plan.include_calculation_steps && (
              <span>✓ Con pasos de cálculo</span>
            )}
            {blueprint.answer_key_plan.include_study_tips && (
              <span>✓ Consejos de estudio</span>
            )}
          </div>
        </div>

        {/* Study recommendations */}
        {blueprint.study_recommendations.length > 0 && (
          <div className="border-t pt-3 space-y-1.5">
            <p className="text-xs font-medium text-foreground">
              Recomendaciones de estudio
            </p>
            <ul className="space-y-1">
              {blueprint.study_recommendations.map((rec, i) => (
                <li key={i} className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">·</span>
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Teacher checklist */}
        {blueprint.teacher_review_checklist.length > 0 && (
          <div className="border-t pt-3 space-y-1.5">
            <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
              Checklist docente
            </p>
            <ul className="space-y-1">
              {blueprint.teacher_review_checklist.map((item, i) => (
                <li key={i} className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                  <span className="text-muted-foreground/50 mt-0.5">□</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Quality notes */}
        {blueprint.quality_notes.length > 0 && (
          <div className="border-t pt-3 space-y-1.5">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Notas de calidad
            </p>
            <ul className="space-y-1">
              {blueprint.quality_notes.map((note, i) => (
                <li key={i} className="text-[11px] text-amber-700 dark:text-amber-400">
                  · {note}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Source quality notes */}
        {(blueprint.source_summary.source_quality_notes ?? []).length > 0 && (
          <div className="border-t pt-3 space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Observaciones de la fuente
            </p>
            <ul className="space-y-1">
              {(blueprint.source_summary.source_quality_notes ?? []).map((note, i) => (
                <li key={i} className="text-[11px] text-muted-foreground">
                  · {note}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Next step info */}
        <div className="border-t pt-3 rounded-lg bg-primary/5 border-primary/20 p-3 -mx-4 -mb-4 rounded-t-none border-x-0 border-b-0">
          <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
            El siguiente paso será generar las preguntas finales del material (PROMPT 15.5 — próximamente).
          </p>
        </div>

        {/* Actions */}
        {canGenerate && (
          <div className="border-t pt-4 space-y-3">
            <TestPrepBlueprintGenerateButton
              documentId={documentId}
              defaultMode={creditMode}
              label="Regenerar estructura con IA"
            />
            <TestPrepBlueprintEditor
              documentId={documentId}
              blueprint={blueprint}
            />
          </div>
        )}
      </div>
    </section>
  );
}
