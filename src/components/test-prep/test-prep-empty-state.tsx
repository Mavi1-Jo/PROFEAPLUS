import { FileQuestion } from "lucide-react";

interface TestPrepEmptyStateProps {
  title?: string;
  description?: string;
  wizardAnchor?: boolean;
}

export function TestPrepEmptyState({
  title = "Aún no tienes materiales de preparación",
  description = "Crea tu primer material desde una planificación mensual o ingresando contenidos manualmente.",
  wizardAnchor = true,
}: TestPrepEmptyStateProps) {
  return (
    <div className="text-center py-12 space-y-3 border rounded-xl bg-muted/20">
      <FileQuestion className="w-10 h-10 text-muted-foreground/30 mx-auto" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">{description}</p>
      </div>
      {wizardAnchor && (
        <a
          href="#test-prep-wizard"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          Ir al asistente de creación
        </a>
      )}
    </div>
  );
}
