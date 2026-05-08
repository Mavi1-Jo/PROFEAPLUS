import { requireAdmin } from "@/lib/admin-access";
import { FlaskConical } from "lucide-react";

export default async function PilotoDocentePage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <FlaskConical className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Piloto docente</h1>
      </div>
      <p className="text-muted-foreground">
        Validación de flujos piloto, checklist A→K y evidencias del piloto docente.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. Los flujos del piloto docente y el registro del checklist A→K se incorporarán aquí con datos reales del piloto.
      </div>
    </div>
  );
}
