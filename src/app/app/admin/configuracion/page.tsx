import { requireAdmin } from "@/lib/admin-access";
import { Settings2, Shield, AlertTriangle } from "lucide-react";

export default async function ConfiguracionAdminPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-6">
      <div className="flex items-center gap-3">
        <Settings2 className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Configuración interna</h1>
      </div>
      <p className="text-muted-foreground">
        Configuración administrativa protegida de PROFEA A+.
      </p>

      {/* Acceso administrador */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-amber-600" />
          <h2 className="font-semibold text-amber-900 dark:text-amber-200">Acceso administrador</h2>
        </div>

        <div className="space-y-3 text-sm text-amber-800 dark:text-amber-300">
          <p>
            Los administradores se definen en la tabla segura{" "}
            <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">
              public.admin_users
            </code>{" "}
            en Supabase. Esta es la fuente canónica y permanente.
          </p>
          <p>
            Para bootstrap inicial o emergencia, se puede usar la variable de entorno{" "}
            <strong>server-only</strong>{" "}
            <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">
              ADMIN_EMAIL_ALLOWLIST
            </code>{" "}
            en Vercel o <code className="bg-amber-100 dark:bg-amber-900 px-1 py-0.5 rounded text-xs">.env.local</code>.
          </p>

          <div className="rounded border border-amber-200 dark:border-amber-800 bg-amber-100/50 dark:bg-amber-900/50 p-3 font-mono text-xs">
            ADMIN_EMAIL_ALLOWLIST=admin1@tudominio.com,admin2@tudominio.com
          </div>

          <div className="flex gap-2 pt-1">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">Reglas de seguridad obligatorias:</p>
              <ul className="list-disc pl-4 space-y-1 text-xs">
                <li>
                  Nunca usar{" "}
                  <code className="bg-amber-100 dark:bg-amber-900 px-0.5 rounded">NEXT_PUBLIC_*</code>{" "}
                  para correos admin — quedarían expuestos al navegador.
                </li>
                <li>Nunca validar permisos admin solo desde el cliente.</li>
                <li>La protección real está en el layout server-side de <code className="bg-amber-100 dark:bg-amber-900 px-0.5 rounded">/app/admin/</code>.</li>
                <li>El sidebar solo oculta visualmente — no es la capa de seguridad.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
            Para agregar un admin — ejecutar en Supabase SQL Editor:
          </p>
          <pre className="text-xs bg-amber-100 dark:bg-amber-900 rounded p-3 overflow-auto whitespace-pre-wrap">
{`INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('admin@tudominio.com', 'superadmin', true, 'Bootstrap inicial')
ON CONFLICT (email) DO UPDATE
  SET role = excluded.role,
      is_active = excluded.is_active,
      notes = excluded.notes;`}
          </pre>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
        El resto de la configuración interna estará disponible próximamente.
      </div>
    </div>
  );
}
