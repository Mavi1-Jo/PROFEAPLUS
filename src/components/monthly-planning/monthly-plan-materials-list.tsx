import { FileText } from "lucide-react";
import type { MonthlyPlanMaterial, MonthlyPlanMaterialType } from "@/app/actions/monthly-planning";

const MATERIAL_TYPE_LABELS: Record<MonthlyPlanMaterialType, string> = {
  week_plan: "Plan de clase",
  objectives: "Objetivos",
  activities: "Actividades",
  printable_resource: "Recurso imprimible",
  presentation: "Presentación",
  guide: "Guía",
  test: "Evaluación",
  answer_key: "Pauta de respuestas",
  rubric: "Rúbrica",
  reinforcement: "Refuerzo",
  teacher_checklist: "Lista de cotejo",
  parent_message: "Mensaje apoderados",
  differentiated: "Diferenciado",
  visual_brief: "Resumen visual",
  other: "Otro",
};

const MATERIAL_TYPE_COLORS: Partial<Record<MonthlyPlanMaterialType, string>> = {
  week_plan: "bg-blue-100 text-blue-700",
  guide: "bg-indigo-100 text-indigo-700",
  test: "bg-red-100 text-red-700",
  teacher_checklist: "bg-amber-100 text-amber-700",
};

interface MonthlyPlanMaterialsListProps {
  materials: MonthlyPlanMaterial[];
}

export function MonthlyPlanMaterialsList({ materials }: MonthlyPlanMaterialsListProps) {
  if (materials.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic">
        Aún no hay materiales generados para esta semana.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {materials.map((mat) => {
        const typeLabel = MATERIAL_TYPE_LABELS[mat.material_type] ?? mat.material_type;
        const typeColor =
          MATERIAL_TYPE_COLORS[mat.material_type] ?? "bg-gray-100 text-gray-600";
        const preview = mat.content_text
          ? mat.content_text.slice(0, 160) + (mat.content_text.length > 160 ? "…" : "")
          : null;
        const date = new Date(mat.created_at).toLocaleDateString("es-CL", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });

        return (
          <div
            key={mat.id}
            className="border rounded-md p-2.5 bg-muted/10 space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                <span className="text-xs font-medium truncate">
                  {mat.title ?? typeLabel}
                </span>
              </div>
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${typeColor}`}
              >
                {typeLabel}
              </span>
            </div>
            {preview && (
              <p className="text-[11px] text-muted-foreground leading-relaxed">{preview}</p>
            )}
            <p className="text-[10px] text-muted-foreground">{date}</p>
          </div>
        );
      })}
    </div>
  );
}
