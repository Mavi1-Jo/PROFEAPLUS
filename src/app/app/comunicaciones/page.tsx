import { getCourses } from "@/app/actions/courses";
import { getMessages } from "@/app/actions/messages";
import { MessageHistoryText } from "@/components/messages/message-history-text";
import { MessageWizard } from "@/components/messages/message-wizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle, Clock, Info } from "lucide-react";
import { AI_TRUNCATION_MARKER } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import Link from "next/link";

const MESSAGE_TYPE_LABELS: Record<string, string> = {
  felicitacion: "Felicitación",
  aviso: "Aviso General",
  atraso: "Inasistencia / Atraso",
  refuerzo: "Refuerzo Pedagógico",
  reunion: "Reunión",
  conducta: "Observación de Conducta",
};

const TONE_LABELS: Record<string, string> = {
  formal: "Formal",
  neutral: "Neutro",
  cercano: "Cercano",
};

const SOURCE_LABELS: Record<string, string> = {
  manual: "Manual",
  alert: "Alerta",
  task: "Pendiente",
};

const SOURCE_COLORS: Record<string, string> = {
  manual: "bg-gray-100 text-gray-600",
  alert: "bg-amber-100 text-amber-700",
  task: "bg-blue-100 text-blue-700",
};

const DRAFT_STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  edited: "Editado",
  approved: "Aprobado",
  copied: "Copiado",
  discarded: "Descartado",
};

const DRAFT_STATUS_COLORS: Record<string, string> = {
  draft: "bg-yellow-50 text-yellow-700",
  edited: "bg-blue-50 text-blue-700",
  approved: "bg-green-50 text-green-700",
  copied: "bg-purple-50 text-purple-700",
  discarded: "bg-gray-50 text-gray-500",
};

type MessageRow = {
  id: string;
  message_type: string;
  tone: string;
  output_text: string;
  created_at: string;
  source_type: string | null;
  draft_status: string | null;
  edited_text: string | null;
  whatsapp_opened_at: string | null;
  alert_id: string | null;
  teacher_task_id: string | null;
  courses: { name: string } | null;
  students: { first_name: string; last_name: string } | null;
};

// PROFEA-293: la página se arma en el servidor (UTC); las horas se muestran en la de Chile.
function formatChileDateTime(value: string) {
  return new Date(value).toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Santiago",
  });
}

export default async function ComunicacionesPage(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>> | Record<string, string | string[] | undefined>;
}) {
  const searchParams = props.searchParams ? await Promise.resolve(props.searchParams) : {};
  const initialCourseId = typeof searchParams.course_id === "string" ? searchParams.course_id : undefined;
  const initialStudentId = typeof searchParams.student_id === "string" ? searchParams.student_id : undefined;
  const initialMotive = typeof searchParams.motive === "string" ? searchParams.motive : undefined;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const courses = user ? await getCourses() : [];
  const rawMessages = user ? await getMessages() : [];
  const messages = (rawMessages ?? []) as unknown as MessageRow[];

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <MessageCircle className="w-7 h-7 sm:w-8 sm:h-8" /> Mensajes a apoderados
        </h1>
        <p className="text-muted-foreground mt-2">
          Redacta mensajes claros y profesionales para apoderados, usando borradores editables antes de enviarlos.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Vista previa.</strong> Explora el redactor de mensajes con IA.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">Crea tu cuenta gratis</AuthModalTrigger>
            {" "}para redactar mensajes reales adaptados a tu estilo de escritura.
          </p>
        </div>
      )}

      {/* Wizard */}
      {courses.length === 0 && user ? (
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30">
          <CardContent className="pt-6 text-center space-y-3">
            <MessageCircle className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-semibold text-foreground">Primero crea un curso</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Para personalizar los mensajes necesitas tener al menos un curso con alumnos.
            </p>
            <Link
              href="/app/cursos"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
            >
              Ir a Cursos y Alumnos →
            </Link>
          </CardContent>
        </Card>
      ) : (
        <MessageWizard
          courses={courses}
          initialCourseId={initialCourseId}
          initialStudentId={initialStudentId}
          initialMotive={initialMotive}
        />
      )}

      {/* Message History */}
      {messages.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
            <Clock className="w-5 h-5" /> Historial de Mensajes
          </h2>
          <div className="grid gap-4">
            {messages.map((msg) => {
              const displayText = msg.edited_text ?? msg.output_text;
              const source = msg.source_type ?? "manual";
              const draftStatus = msg.draft_status ?? "draft";

              return (
                <Card key={msg.id} className="hover:shadow-sm transition-shadow">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <CardTitle className="text-sm font-medium flex flex-wrap items-center gap-2">
                        <span>{MESSAGE_TYPE_LABELS[msg.message_type] || msg.message_type}</span>
                        <span className="text-xs font-normal bg-accent px-2 py-0.5 rounded-full text-muted-foreground">
                          {TONE_LABELS[msg.tone] || msg.tone}
                        </span>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                            SOURCE_COLORS[source] ?? "bg-gray-100 text-gray-600"
                          }`}
                        >
                          Origen: {SOURCE_LABELS[source] ?? source}
                        </span>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                            DRAFT_STATUS_COLORS[draftStatus] ?? "bg-gray-50 text-gray-500"
                          }`}
                        >
                          {DRAFT_STATUS_LABELS[draftStatus] ?? draftStatus}
                        </span>
                      </CardTitle>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {formatChileDateTime(msg.created_at)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-1">
                      {msg.courses?.name || "General"}
                      {msg.students
                        ? ` • ${msg.students.first_name} ${msg.students.last_name}`
                        : ""}
                    </p>
                    {msg.whatsapp_opened_at && (
                      <p className="text-xs text-muted-foreground mb-1">
                        Abierto en WhatsApp: {formatChileDateTime(msg.whatsapp_opened_at)}
                      </p>
                    )}
                    {displayText?.includes(AI_TRUNCATION_MARKER) && (
                      <div className="mb-2">
                        <ContentLimitNotice />
                      </div>
                    )}
                    <MessageHistoryText text={displayText ?? ""} />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
