import { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  FileQuestion,
  Calendar,
  BookOpen,
  ListChecks,
  FileOutput,
  Sparkles,
} from "lucide-react";
import { getTestPrepDocument } from "@/app/actions/test-prep";
import type { TestPrepBlueprint } from "@/app/actions/test-prep";
import { TestPrepStatusBadge, SOURCE_LABELS, DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from "@/components/test-prep/test-prep-status-badge";
import { TestPrepDocumentEditForm } from "@/components/test-prep/test-prep-document-edit-form";
import { TestPrepBlueprintPanel } from "@/components/test-prep/test-prep-blueprint-panel";

export const metadata: Metadata = {
  title: "Detalle de material | Profe A+",
};

export default async function TestPrepDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getTestPrepDocument(id);

  if (!result.ok) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link
          href="/app/preparacion-pruebas"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Volver a Preparación de pruebas
        </Link>
        <div className="border rounded-lg p-8 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">Material no disponible</p>
          <p className="text-xs text-muted-foreground">
            No encontramos este material o no tienes permiso para verlo.
          </p>
        </div>
      </div>
    );
  }

  const doc = result.data;
  const isArchived = doc.status === "archived";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Volver */}
      <Link
        href="/app/preparacion-pruebas"
        className="inline-flex items-center text-sm text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="w-4 h-4 mr-1" />
        Volver a Preparación de pruebas
      </Link>

      {/* Header */}
      <div className={`border rounded-xl p-5 bg-card space-y-3 ${isArchived ? "opacity-70 border-dashed" : ""}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <FileQuestion className="w-5 h-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight leading-snug">{doc.title}</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {doc.subject}
                {doc.level ? ` · ${doc.level}` : ""}
              </p>
            </div>
          </div>
          <TestPrepStatusBadge status={doc.status} />
        </div>

        {/* Meta */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground border-t pt-3">
          <span className="flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5" />
            {SOURCE_LABELS[doc.source_type] ?? doc.source_type}
          </span>
          {doc.difficulty && (
            <span className="flex items-center gap-1">
              Dificultad: {DIFFICULTY_LABELS[doc.difficulty] ?? doc.difficulty}
            </span>
          )}
          {doc.total_questions != null && doc.total_questions > 0 && (
            <span className="flex items-center gap-1">
              <ListChecks className="w-3.5 h-3.5" />
              {doc.total_questions} preguntas
            </span>
          )}
          {doc.total_points != null && doc.total_points > 0 && (
            <span>{doc.total_points} pts</span>
          )}
          {doc.include_answers && (
            <span className="text-green-600 dark:text-green-400">✓ Respuestas incluidas</span>
          )}
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {new Date(doc.updated_at).toLocaleDateString("es-CL", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>

        {/* Question types */}
        {doc.question_types.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {doc.question_types.map((type) => (
              <span
                key={type}
                className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/10 text-primary"
              >
                {QUESTION_TYPE_LABELS[type] ?? type}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Edit form */}
      <TestPrepDocumentEditForm doc={doc} />

      {/* Blueprint panel */}
      <TestPrepBlueprintPanel
        documentId={doc.id}
        creditMode={doc.credit_mode}
        status={doc.status}
        blueprint={doc.blueprint_json as TestPrepBlueprint | null}
      />

      {/* Contents info */}
      {(doc.contents_text || doc.objective_text) && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Contenidos e información</h2>
          <div className="border rounded-xl bg-card p-4 space-y-3">
            {doc.objective_text && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Objetivo de aprendizaje</p>
                <p className="text-sm text-foreground whitespace-pre-wrap">{doc.objective_text}</p>
              </div>
            )}
            {doc.contents_text && (
              <div className={doc.objective_text ? "border-t pt-3" : ""}>
                <p className="text-xs font-medium text-muted-foreground mb-1">Contenidos</p>
                <p className="text-sm text-foreground whitespace-pre-wrap">{doc.contents_text}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Questions section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <ListChecks className="w-4 h-4" />
            Preguntas
            {doc.questions.length > 0 && (
              <span className="text-muted-foreground font-normal">({doc.questions.length})</span>
            )}
          </h2>
          {doc.status !== "archived" && doc.status !== "published" && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground border rounded-full px-2.5 py-0.5">
              <Sparkles className="w-3 h-3" />
              Generación IA — próximamente
            </span>
          )}
        </div>

        {doc.questions.length === 0 ? (
          <div className="border rounded-xl bg-muted/20 p-6 text-center space-y-2">
            <ListChecks className="w-8 h-8 text-muted-foreground/30 mx-auto" />
            <p className="text-sm font-medium text-foreground">Sin preguntas todavía</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              La generación de preguntas con IA estará disponible próximamente.
            </p>
          </div>
        ) : (
          <div className="border rounded-xl bg-card divide-y">
            {doc.questions.map((q, i) => (
              <div key={q.id} className="p-4 space-y-1.5">
                <div className="flex items-start gap-2">
                  <span className="text-xs text-muted-foreground font-mono shrink-0 mt-0.5">
                    {i + 1}.
                  </span>
                  <p className="text-sm text-foreground">{q.question_text}</p>
                </div>
                <div className="flex flex-wrap gap-2 ml-5 text-[11px] text-muted-foreground">
                  <span>{QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}</span>
                  {q.points > 0 && <span>{q.points} pt{q.points !== 1 ? "s" : ""}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Exports section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <FileOutput className="w-4 h-4" />
            Exportaciones
            {doc.exports.length > 0 && (
              <span className="text-muted-foreground font-normal">({doc.exports.length})</span>
            )}
          </h2>
          {doc.status !== "archived" && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground border rounded-full px-2.5 py-0.5">
              <FileOutput className="w-3 h-3" />
              Exportar — próximamente
            </span>
          )}
        </div>

        {doc.exports.length === 0 ? (
          <div className="border rounded-xl bg-muted/20 p-6 text-center space-y-2">
            <FileOutput className="w-8 h-8 text-muted-foreground/30 mx-auto" />
            <p className="text-sm font-medium text-foreground">Sin exportaciones</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              La exportación a DOCX y PDF estará disponible próximamente.
            </p>
          </div>
        ) : (
          <div className="border rounded-xl bg-card divide-y">
            {doc.exports.map((exp) => (
              <div key={exp.id} className="px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium uppercase">{exp.format}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(exp.created_at).toLocaleDateString("es-CL", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">{exp.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
