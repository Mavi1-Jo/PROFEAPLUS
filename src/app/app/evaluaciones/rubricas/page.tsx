import { getRubrics } from "@/app/actions/rubrics";
import { AlertCircle, Library, Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { RUBRIC_STATUS_LABELS } from "@/lib/rubrics/status-labels";

export const dynamic = "force-dynamic";

export default async function RubricsLibraryPage({
  searchParams = {},
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
} = {}) {
  let rubrics;
  let errorState = false;

  try {
    rubrics = await getRubrics();
  } catch {
    errorState = true;
  }

  const createdId = typeof searchParams.created === "string" ? searchParams.created : null;
  const isCreatedMatch = createdId && rubrics?.some((r) => r.id === createdId);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Library className="w-6 h-6 text-primary" />
            Biblioteca de rúbricas
          </h1>
          <p className="text-muted-foreground mt-2">
            Aquí encontrarás las rúbricas que has guardado. Puedes usarlas para evaluar a tus estudiantes.
          </p>
        </div>
        <Link href="/app/evaluaciones/rubricas/crear" className={buttonVariants()}>
          <Plus className="w-4 h-4 mr-2" />
          Nueva rúbrica
        </Link>
      </header>

      {isCreatedMatch && (
        <div className="bg-green-50 dark:bg-green-950/30 text-green-800 dark:text-green-300 p-4 rounded-lg flex items-start gap-3">
          <p>Rúbrica creada correctamente.</p>
        </div>
      )}

      {errorState ? (
        <div className="bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 p-4 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
          <p>No pudimos cargar tus rúbricas. Intenta nuevamente más tarde.</p>
        </div>
      ) : rubrics && rubrics.length === 0 ? (
        <div className="bg-accent/40 border border-border p-8 rounded-lg text-center text-muted-foreground">
          <p>Aún no tienes rúbricas guardadas.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rubrics?.map((rubric) => {
            const totalPoints = rubric.criteria_json.reduce((sum, c) => sum + (c.maxPoints || 0), 0);
            return (
              <Link
                key={rubric.id}
                href={`/app/evaluaciones/rubricas/${rubric.id}`}
                className="bg-card border border-border p-5 rounded-lg shadow-sm flex flex-col hover:border-primary transition-colors block"
              >
                <h2 className="font-medium text-lg mb-2 line-clamp-2">{rubric.name}</h2>
                {rubric.status && (
                  <span className="self-start mb-2 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                    {RUBRIC_STATUS_LABELS[rubric.status]}
                  </span>
                )}
                <div className="text-sm text-muted-foreground mt-auto space-y-1">
                  <p>Criterios: {rubric.criteria_json.length}</p>
                  <p>Puntaje máximo: {totalPoints} pts</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
