import { getRubric, getRubricStatus, type Rubric } from "@/app/actions/rubrics";
import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { RubricEditor } from "@/components/rubrics/rubric-editor";
import { RubricDeleteControl } from "@/components/rubrics/rubric-delete-control";
import { RubricStatusControl } from "@/components/rubrics/rubric-status-control";
import { RUBRIC_STATUS_LABELS } from "@/lib/rubrics/status-labels";

export default async function RubricDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  let result;
  try {
    result = await getRubric(resolvedParams.id);
  } catch {
    result = { success: false as const, error: "No pudimos cargar la rúbrica." };
  }

  if (!result.success) {
    const isNotFound = "notFound" in result && result.notFound;
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div>
          <Link href="/app/evaluaciones/rubricas" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Volver a rúbricas
          </Link>
        </div>

        {isNotFound ? (
          <div className="bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900 p-6 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-semibold text-lg">Rúbrica no encontrada</h2>
              <p className="mt-1 text-sm">
                La rúbrica solicitada no existe o no tienes permisos para verla.
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-900 p-6 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-semibold text-lg">No pudimos cargar la rúbrica</h2>
              <p className="mt-1 text-sm">
                Ocurrió un error inesperado al obtener los datos. Por favor, intenta nuevamente más tarde.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  const rubric = result.rubric;
  // Sin estado conocido no se ofrecen cambios de estado.
  let status: Rubric["status"];
  try {
    status = await getRubricStatus(rubric.id);
  } catch {
    status = undefined;
  }
  const isArchived = status === "archived";

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/app/evaluaciones/rubricas" className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Volver a rúbricas
        </Link>
        <div className="flex items-center gap-2">
          {status && <RubricStatusControl rubricId={rubric.id} rubricName={rubric.name} status={status} />}
          {(!status || status === "draft") && <RubricDeleteControl rubricId={rubric.id} rubricName={rubric.name} />}
        </div>
      </div>

      <header className="space-y-2 border-b pb-4">
        <h1 className="text-2xl font-bold">{isArchived ? rubric.name : "Editar rúbrica"}</h1>
        <p className="text-sm text-muted-foreground">
          {status && `Estado: ${RUBRIC_STATUS_LABELS[status]}. `}
          {isArchived
            ? "Está archivada: puedes consultarla, pero no editarla."
            : "Modifica el nombre y criterios de tu rúbrica."}
        </p>
      </header>

      {isArchived ? (
        <ul className="space-y-3">
          {rubric.criteria_json.map((c, index) => (
            <li key={index} className="p-4 border rounded-lg bg-card">
              <div className="flex justify-between gap-4">
                <span className="font-medium">{c.name}</span>
                <span className="text-sm text-muted-foreground">{c.maxPoints} pts</span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{c.description}</p>
            </li>
          ))}
        </ul>
      ) : (
        <RubricEditor
          mode="edit"
          rubricId={rubric.id}
          initialName={rubric.name}
          initialCriteria={rubric.criteria_json}
        />
      )}
    </div>
  );
}

