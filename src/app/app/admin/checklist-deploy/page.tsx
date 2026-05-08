import { requireAdmin } from "@/lib/admin-access";
import { Rocket } from "lucide-react";

export default async function ChecklistDeployPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <Rocket className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Checklist deploy</h1>
      </div>
      <p className="text-muted-foreground">
        Checklist interno antes de cada despliegue productivo de PROFEA A+.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Módulo interno — disponible próximamente.
      </div>
    </div>
  );
}
