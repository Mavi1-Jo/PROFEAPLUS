import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCanonicalLegalAcceptanceStatus } from "@/lib/legal/canonical-legal-writer";
import { ReacceptanceForm } from "@/components/auth/reacceptance-form";

/**
 * R2 -- Reacceptance page for existing authenticated users.
 * Server-side: checks auth, checks canonical DB, renders form or redirects.
 * - Authenticated + no canonical acceptance -> render form (no redirect loop)
 * - Authenticated + already accepted -> redirect to /app
 * - Not authenticated -> redirect to /login
 * - DB error -> fail closed (500, not redirect-as-if-needs-acceptance)
 */
export default async function ReaceptarTerminosPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  // Check canonical DB authority
  let status: { ok: boolean; missing: Array<"terms" | "privacy" | "teacherResponsibility"> };
  try {
    status = await getCanonicalLegalAcceptanceStatus(user.id);
  } catch {
    // DB error: fail closed -- render error, do NOT redirect as if missing acceptance
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-sm text-center space-y-4">
          <p className="text-destructive font-medium">
            No pudimos verificar tu estado legal. Intenta nuevamente mas tarde.
          </p>
        </div>
      </div>
    );
  }

  if (status.ok) {
    // Already accepted: redirect to /app
    redirect("/app");
  }

  // Missing acceptance: render the reacceptance form
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Documentos Legales Actualizados</h1>
          <p className="text-sm text-muted-foreground">
            Para continuar usando Profe A+, acepta los documentos vigentes.
          </p>
        </div>
        <ReacceptanceForm />
      </div>
    </div>
  );
}