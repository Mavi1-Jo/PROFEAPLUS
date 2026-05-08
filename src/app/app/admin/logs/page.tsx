import { requireAdmin } from "@/lib/admin-access";
import { FileWarning } from "lucide-react";

export default async function LogsPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <FileWarning className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Logs y errores</h1>
      </div>
      <p className="text-muted-foreground">
        Resumen de errores controlados y eventos críticos del sistema.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. El resumen de errores controlados y eventos críticos del sistema se registrará aquí para uso técnico interno.
      </div>
    </div>
  );
}
