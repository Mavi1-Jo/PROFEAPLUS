import { requireAdmin } from "@/lib/admin-access";
import { UserCog } from "lucide-react";

export default async function CuentasPilotoPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <UserCog className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Cuentas piloto</h1>
      </div>
      <p className="text-muted-foreground">
        Gestión de cuentas autorizadas para participar en el piloto de PROFEA A+.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. La gestión y activación de cuentas docentes autorizadas para el piloto se administrará aquí.
      </div>
    </div>
  );
}
