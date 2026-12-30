"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, MessageSquare, FileText, Award } from "lucide-react";
import type { StudentHistoryEvent } from "@/app/actions/memory";

interface StudentHistoryTimelineProps {
  events: StudentHistoryEvent[];
  error?: string | null;
}

export function StudentHistoryTimeline({ events, error }: StudentHistoryTimelineProps) {
  if (error) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
            Historial Pedagógico
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-4 text-sm text-red-600 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-md">
            {error}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!events || events.length === 0) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
            Historial Pedagógico
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground text-center py-6 bg-muted rounded-lg">
            Aún no hay actividad pedagógica registrada para este estudiante.
          </p>
        </CardContent>
      </Card>
    );
  }

  const getEventBadge = (type: string, status: string) => {
    if (type === "message") {
      return (
        <span className="font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs inline-flex items-center gap-1">
          <MessageSquare className="w-3 h-3" /> Mensaje
        </span>
      );
    }
    if (type === "report") {
      const isDraft = status === "draft";
      return (
        <span className={`font-medium px-2 py-0.5 rounded text-xs inline-flex items-center gap-1 ${isDraft ? "text-amber-700 bg-amber-50" : "text-indigo-700 bg-indigo-50"}`}>
          <FileText className="w-3 h-3" /> {isDraft ? "Informe (Borrador)" : "Informe"}
        </span>
      );
    }
    if (type === "assessment") {
      const isPublished = status === "published";
      const isApproved = status === "approved";
      return (
        <span className={`font-medium px-2 py-0.5 rounded text-xs inline-flex items-center gap-1 ${isPublished ? "text-green-700 bg-green-50" : isApproved ? "text-blue-700 bg-blue-50" : "text-amber-700 bg-amber-50"}`}>
          <Award className="w-3 h-3" /> {isPublished ? "Publicado" : isApproved ? "Aprobado" : "Evaluación"}
        </span>
      );
    }
    return (
      <span className="font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded text-xs">
        {type}
      </span>
    );
  };

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center text-lg">
          <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
          Historial Pedagógico
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="text-xs font-semibold text-muted-foreground tracking-wider uppercase mb-1">
            Total: {events.length} {events.length === 1 ? "registro" : "registros"}
          </div>

          {events.map((event) => (
            <div key={event.id} className="text-sm pb-3 border-b last:border-0 border-border space-y-1">
              <div className="flex justify-between items-start">
                <div>{getEventBadge(event.type, event.status)}</div>
                <span className="text-[10px] text-muted-foreground">
                  {event.occurredAt ? new Date(event.occurredAt).toLocaleDateString("es-CL") : ""}
                </span>
              </div>
              <p className="text-xs font-medium text-foreground">{event.title}</p>
              <p className="text-xs text-muted-foreground line-clamp-2">{event.summary}</p>
              {event.gradeNumeric != null && (
                <div className="text-xs font-semibold text-green-600 dark:text-green-400">
                  Nota: {event.gradeNumeric}
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
