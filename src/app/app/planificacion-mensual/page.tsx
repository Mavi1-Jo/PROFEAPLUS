import { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getMonthlyPlans } from "@/app/actions/monthly-planning";
import { getCourses } from "@/app/actions/courses";
import { MonthlyPlanList } from "@/components/monthly-planning/monthly-plan-list";
import { NewMonthlyPlanButton } from "@/components/monthly-planning/new-monthly-plan-button";
import { CalendarDays, Info } from "lucide-react";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export const metadata: Metadata = {
  title: "Planificación mensual | Profe A+",
  description: "Organiza un mes de clases a partir de tu temario, pauta u objetivo curricular.",
};

export default async function PlanificacionMensualPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [plans, courses] = user
    ? await Promise.all([getMonthlyPlans(), getCourses()])
    : [[], []];

  const coursesForUI = (courses ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Encabezado */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <CalendarDays className="w-8 h-8" /> Planificación mensual
        </h1>
        <p className="text-muted-foreground mt-2">
          Organiza un mes de clases a partir de tu temario, pauta u objetivo curricular. Primero
          crea el plan; luego podrás revisar semanas y generar materiales.
        </p>
      </div>

      {/* Banner para usuarios no autenticados */}
      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Aquí podrás planificar un mes completo de clases y generar materiales con IA.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para comenzar.
          </p>
        </div>
      )}

      {/* Botón nueva planificación (solo para usuarios autenticados) */}
      {user && (
        <div className="flex justify-end">
          <NewMonthlyPlanButton courses={coursesForUI} />
        </div>
      )}

      {/* Lista de planificaciones */}
      <section className="space-y-3">
        {user && (
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              Mis planificaciones{" "}
              {plans.length > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  ({plans.length})
                </span>
              )}
            </h2>
          </div>
        )}
        <MonthlyPlanList plans={plans} courses={coursesForUI} />
      </section>
    </div>
  );
}
