import { createClient } from "@/lib/supabase/server";
import { MissingDataNotice } from "@/components/shared/missing-data-notice";
import { listObservationsService } from "@/lib/domains/wellbeing/wellbeing-service";
import { WellbeingPanel, type ObservationRow } from "@/components/wellbeing/wellbeing-panel";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";

export const dynamic = "force-dynamic";

export default async function ConvivenciaPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-10">
        <h1 className="text-2xl font-bold">Convivencia escolar</h1>
        <p className="text-muted-foreground">Inicia sesión para registrar observaciones y derivaciones de tus estudiantes.</p>
        <AuthModalTrigger mode="login" className="text-primary underline font-medium">Iniciar sesión</AuthModalTrigger>
      </div>
    );
  }

  const [{ data: students }, observations] = await Promise.all([
    supabase.from("students").select("id, first_name, last_name").eq("user_id", user.id).order("last_name", { ascending: true }),
    listObservationsService(supabase, user.id),
  ]);

  const options = (students ?? []).map((s: { id: string; first_name: string; last_name: string }) => ({
    id: s.id,
    name: `${s.last_name}, ${s.first_name}`,
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Convivencia escolar</h1>
        <p className="text-muted-foreground text-sm">
          Registro privado del docente. La derivación es un borrador tuyo y solo se concreta con tu aprobación. Sin diagnósticos ni sanciones automáticas.
        </p>
      </div>
      {options.length === 0 && (
        <MissingDataNotice
          title="Primero añade alumnos"
          description="Cada registro es sobre un alumno. Añádelos dentro de un curso para poder guardar."
        />
      )}
      <WellbeingPanel students={options} observations={observations as unknown as ObservationRow[]} />
    </div>
  );
}
