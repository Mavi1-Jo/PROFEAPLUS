import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMeetingDetailService } from "@/lib/domains/meetings/meeting-service";
import { MeetingDetail } from "@/components/meetings/meeting-detail";

export const dynamic = "force-dynamic";

export default async function ReunionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  let detail;
  try {
    detail = await getMeetingDetailService(supabase, user.id, id);
  } catch {
    notFound();
  }

  const { data: students } = await supabase
    .from("students")
    .select("id, first_name, last_name")
    .eq("course_id", detail.meeting.course_id)
    .eq("user_id", user.id)
    .order("last_name", { ascending: true });

  const byStudent = new Map(detail.responses.map((r) => [r.student_id, r.response]));
  const rows = (students ?? []).map((s: { id: string; first_name: string; last_name: string }) => ({
    id: s.id,
    name: `${s.last_name}, ${s.first_name}`,
    response: byStudent.get(s.id) ?? ("sin_respuesta" as const),
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Respuestas y minuta</h1>
      <MeetingDetail
        meetingId={id}
        status={detail.meeting.status}
        students={rows}
        summary={detail.minutes?.summary ?? ""}
        agreements={detail.minutes?.agreements ?? []}
        approved={Boolean(detail.minutes?.approved_at)}
      />
    </div>
  );
}
