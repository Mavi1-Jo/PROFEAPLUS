import { createClient } from "@/lib/supabase/server";
import { getTeacherCalendarEvents } from "@/app/actions/calendar";
import { TeacherCalendarView } from "@/components/calendar/teacher-calendar-view";
import { CalendarDays, Info } from "lucide-react";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export const metadata = {
  title: "Calendario Docente — Profe A+",
  description:
    "Calendario unificado con evaluaciones, planificaciones mensuales y tareas pedagógicas.",
};

export default async function CalendarioPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { events } = user
    ? await getTeacherCalendarEvents()
    : { events: [] };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <CalendarDays className="w-8 h-8 text-primary" /> Calendario Docente Unificado
        </h1>
        <p className="text-muted-foreground mt-2">
          Visualiza todas tus evaluaciones programadas, entregas, hitos de planificación y tareas pedagógicas en un solo lugar.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Modo Exploración.</strong> Aquí verás tu agenda docente unificada con sincronización a Google Calendar, Outlook y Apple Calendar.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            para organizar tu calendario escolar.
          </p>
        </div>
      )}

      <TeacherCalendarView
        initialEvents={events}
        isAuthenticated={Boolean(user)}
      />
    </div>
  );
}
