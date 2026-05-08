import { requireAdmin } from "@/lib/admin-access";
import { MessageCircleMore } from "lucide-react";

export default async function FeedbackPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <div className="flex items-center gap-3">
        <MessageCircleMore className="w-6 h-6 text-amber-600" />
        <h1 className="text-2xl font-bold">Feedback de docentes</h1>
      </div>
      <p className="text-muted-foreground">
        Recepción y seguimiento de comentarios del piloto docente.
      </p>
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Panel en preparación. Los comentarios y valoraciones de los docentes participantes del piloto se consolidarán aquí para análisis y seguimiento.
      </div>
    </div>
  );
}
