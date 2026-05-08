import { requireAdmin } from "@/lib/admin-access";
import { ServerCog } from "lucide-react";

export default async function AdminDiagnosticoPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <ServerCog className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Diagnóstico del sistema</h1>
      </div>
      <p className="text-muted-foreground">
        Panel interno para revisar salud de rutas, servicios, variables esperadas y estado general.
        No expone valores de variables de entorno.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. La revisión de salud de rutas, servicios, variables y estado general del sistema estará disponible aquí para uso técnico exclusivo.
      </div>
    </div>
  );
}
