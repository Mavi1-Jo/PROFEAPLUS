import { createClient } from "@/lib/supabase/server";
import { MissingDataNotice } from "@/components/shared/missing-data-notice";
import { listMeetingsService } from "@/lib/domains/meetings/meeting-service";
import { MeetingsPanel, type MeetingRow } from "@/components/meetings/meetings-panel";

export const dynamic = "force-dynamic";

export default async function ReunionesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null; // /app/* sin sesion ya redirige a /login en el middleware

  const [{ data: courses }, meetings] = await Promise.all([
    supabase.from("courses").select("id, name").eq("user_id", user.id).order("name", { ascending: true }),
    listMeetingsService(supabase, user.id),
  ]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Reuniones de apoderados</h1>
        <p className="text-muted-foreground text-sm">Convocatoria, respuestas, minuta y acuerdos. La minuta es tuya: la redactas y la apruebas.</p>
      </div>
      {(courses ?? []).length === 0 && (
        <MissingDataNotice
          title="Primero crea un curso"
          description="Las reuniones se convocan por curso. Crea uno para poder convocar."
        />
      )}
      <MeetingsPanel courses={(courses ?? []) as { id: string; name: string }[]} meetings={meetings as MeetingRow[]} />
    </div>
  );
}
