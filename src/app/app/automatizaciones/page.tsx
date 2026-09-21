import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import {
  getAutomationCatalogAction,
  getTeacherAutomationsAction,
  getAutomationHistoryAction,
  getPendingApprovalsAction,
} from "@/app/actions/automations";
import { getCourses } from "@/app/actions/courses";
import { AutomationHubClient } from "@/components/automations/automation-hub-client";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { Info } from "lucide-react";

export const metadata: Metadata = {
  title: "Automatizaciones Pedagógicas | Profe A+",
  description:
    "Centro de reglas y automatizaciones docentes: alertas de asistencia, tareas y comunicaciones con control humano.",
};

export default async function AutomatizacionesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Load catalog statically/safely
  const catalog = await getAutomationCatalogAction();

  // Load user data if authenticated
  let definitions: Awaited<ReturnType<typeof getTeacherAutomationsAction>> = [];
  let history: Awaited<ReturnType<typeof getAutomationHistoryAction>> = [];
  let approvals: Awaited<ReturnType<typeof getPendingApprovalsAction>> = [];
  let courses: Array<{ id: string; name: string }> = [];

  if (user) {
    const [defsRes, histRes, apprvRes, coursesRes] = await Promise.allSettled([
      getTeacherAutomationsAction(),
      getAutomationHistoryAction(),
      getPendingApprovalsAction(),
      getCourses(),
    ]);

    if (defsRes.status === "fulfilled") definitions = defsRes.value;
    if (histRes.status === "fulfilled") history = histRes.value;
    if (apprvRes.status === "fulfilled") approvals = apprvRes.value;
    if (coursesRes.status === "fulfilled" && coursesRes.value) {
      courses = (coursesRes.value as Array<{ id: string; name: string }>).map((c) => ({
        id: c.id,
        name: c.name,
      }));
    }
  }

  return (
    <div className="space-y-6">
      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm max-w-6xl mx-auto">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground text-xs">
            <strong>Vista previa del Catálogo.</strong> Aquí puedes explorar las 29 plantillas de flujos y reglas docentes de Profe A+.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            o inicia sesión para activar y personalizar automatizaciones en tus cursos.
          </p>
        </div>
      )}

      <AutomationHubClient
        initialCatalog={catalog}
        initialDefinitions={definitions}
        initialHistory={history}
        initialApprovals={approvals}
        courses={courses}
      />
    </div>
  );
}
