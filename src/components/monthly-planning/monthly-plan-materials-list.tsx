import type { MonthlyPlanMaterial, MonthlyPlanCreditMode } from "@/app/actions/monthly-planning";
import { MonthlyPlanMaterialCard } from "./monthly-plan-material-card";

interface MonthlyPlanMaterialsListProps {
  materials: MonthlyPlanMaterial[];
  planCreditMode: MonthlyPlanCreditMode;
}

export function MonthlyPlanMaterialsList({ materials, planCreditMode }: MonthlyPlanMaterialsListProps) {
  if (materials.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic">
        Aún no hay materiales generados para esta semana.
      </p>
    );
  }

  // Activos primero (draft, approved), archivados al final
  const sorted = [...materials].sort((a, b) => {
    if (a.status === "archived" && b.status !== "archived") return 1;
    if (a.status !== "archived" && b.status === "archived") return -1;
    return 0;
  });

  return (
    <div className="space-y-2">
      {sorted.map((mat) => (
        <MonthlyPlanMaterialCard key={mat.id} material={mat} planCreditMode={planCreditMode} />
      ))}
    </div>
  );
}
