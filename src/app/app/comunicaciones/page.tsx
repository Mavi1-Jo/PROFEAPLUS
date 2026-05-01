import { getCourses } from "@/app/actions/courses";
import { getMessages } from "@/app/actions/messages";
import { MessageWizard } from "@/components/messages/message-wizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle, Clock } from "lucide-react";
import Link from "next/link";

const MESSAGE_TYPE_LABELS: Record<string, string> = {
  felicitacion: "🎉 Felicitación",
  aviso: "📢 Aviso General",
  atraso: "⏰ Inasistencia / Atraso",
  refuerzo: "📚 Refuerzo Pedagógico",
  reunion: "🤝 Reunión",
  conducta: "🔔 Observación de Conducta",
};

const TONE_LABELS: Record<string, string> = {
  formal: "Formal",
  neutral: "Neutro",
  cercano: "Cercano",
};

export default async function ComunicacionesPage() {
  const [courses, messages] = await Promise.all([getCourses(), getMessages()]);

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <MessageCircle className="w-8 h-8" /> Comunicaciones
        </h1>
        <p className="text-muted-foreground mt-2">
          Redacta mensajes humanizados a apoderados con el tono adecuado. Copia y pega en WhatsApp o correo.
        </p>
      </div>

      {/* Wizard */}
      {courses.length === 0 ? (
        <Card className="border-amber-200 bg-amber-50/50">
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
        <MessageWizard courses={courses} />
      )}

      {/* Message History */}
      {messages.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold flex items-center gap-2 text-foreground">
            <Clock className="w-5 h-5" /> Historial de Mensajes
          </h2>
          <div className="grid gap-4">
            {messages.map((msg) => (
              <Card key={msg.id} className="hover:shadow-sm transition-shadow">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <span>{MESSAGE_TYPE_LABELS[msg.message_type] || msg.message_type}</span>
                      <span className="text-xs font-normal bg-accent px-2 py-0.5 rounded-full text-muted-foreground">
                        {TONE_LABELS[msg.tone] || msg.tone}
                      </span>
                    </CardTitle>
                    <span className="text-xs text-muted-foreground">
                      {new Date(msg.created_at).toLocaleDateString("es-CL", {
                        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
                      })}
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-1">
                    {msg.courses?.name || "General"}
                    {msg.students ? ` • ${msg.students.first_name} ${msg.students.last_name}` : ""}
                  </p>
                  <p className="text-sm text-foreground line-clamp-3">
                    {msg.output_text}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
