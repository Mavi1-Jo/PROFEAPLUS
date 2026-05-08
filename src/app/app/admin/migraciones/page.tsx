import { requireAdmin } from "@/lib/admin-access";
import { Database } from "lucide-react";

export default async function MigracionesPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <Database className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Migraciones</h1>
      </div>
      <p className="text-muted-foreground">
        Estado documental de migraciones locales y remotas de la base de datos.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. El estado documental de migraciones locales y remotas de la base de datos se revisará aquí por el equipo técnico.
      </div>
    </div>
  );
}
