"use client";

import { useState, useTransition } from "react";
import type { TeacherCalendarEvent } from "@/lib/calendar/teacher-calendar-service";
import { exportTeacherCalendarIcsAction } from "@/app/actions/calendar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  CalendarDays,
  Download,
  Calendar as CalendarIcon,
  ListTodo,
  BookOpen,
  ClipboardList,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Filter,
  Sparkles,
  Info,
  X,
} from "lucide-react";
import Link from "next/link";

interface TeacherCalendarViewProps {
  initialEvents: TeacherCalendarEvent[];
  isAuthenticated: boolean;
}

export function TeacherCalendarView({
  initialEvents,
  isAuthenticated,
}: TeacherCalendarViewProps) {
  const [events] = useState<TeacherCalendarEvent[]>(initialEvents);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"agenda" | "calendar">("agenda");
  const [isPending, startTransition] = useTransition();
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const filteredEvents = events.filter((ev) => {
    if (selectedCategory === "ALL") return true;
    return ev.category === selectedCategory;
  });

  const handleDownloadIcs = () => {
    startTransition(async () => {
      const res = await exportTeacherCalendarIcsAction();
      if (res.success && res.content) {
        const blob = new Blob([res.content], {
          type: res.mimeType || "text/calendar;charset=utf-8;",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = res.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 4000);
      }
    });
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case "EVALUACION":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
            <ClipboardList className="w-3 h-3" /> Evaluación
          </span>
        );
      case "PLANIFICACION":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
            <BookOpen className="w-3 h-3" /> Planificación
          </span>
        );
      case "TAREA":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            <ListTodo className="w-3 h-3" /> Tarea
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300">
            Evento
          </span>
        );
    }
  };

  return (
    <div className="space-y-6" data-testid="teacher-calendar-view">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card p-4 rounded-xl border border-border shadow-xs">
        {/* Category Filters */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Filtrar:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              selectedCategory === "ALL"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Todos ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory("EVALUACION")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              selectedCategory === "EVALUACION"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Evaluaciones ({events.filter((e) => e.category === "EVALUACION").length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory("PLANIFICACION")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              selectedCategory === "PLANIFICACION"
                ? "bg-purple-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Planificación ({events.filter((e) => e.category === "PLANIFICACION").length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory("TAREA")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              selectedCategory === "TAREA"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Tareas ({events.filter((e) => e.category === "TAREA").length})
          </button>
        </div>

        {/* Export & Sync Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSyncModal(true)}
            className="text-xs"
          >
            <CalendarIcon className="w-3.5 h-3.5 mr-1.5" /> ¿Cómo Sincronizar?
          </Button>

          <Button
            size="sm"
            onClick={handleDownloadIcs}
            disabled={isPending}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            data-testid="export-calendar-ics-button"
          >
            {isPending ? (
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 mr-1.5" />
            )}
            Exportar Calendario (.ics)
          </Button>
        </div>
      </div>

      {/* Download Success Notice */}
      {downloadSuccess && (
        <div className="p-3 bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          Archivo .ics descargado exitosamente. Ya puedes importarlo o suscribirte desde Google Calendar, Outlook o Apple Calendar.
        </div>
      )}

      {/* Events List / Agenda */}
      {filteredEvents.length === 0 ? (
        <div className="bg-card p-12 text-center rounded-2xl border border-dashed border-border shadow-xs flex flex-col items-center">
          <CalendarDays className="w-12 h-12 text-muted-foreground/40 mb-3" />
          <h3 className="text-base font-semibold text-foreground">
            No hay eventos programados en esta vista
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mt-1">
            Tus evaluaciones programadas, hitos de planificación mensual y tareas pendientes aparecerán aquí automáticamente.
          </p>
          <div className="flex gap-3 mt-4">
            <Link
              href="/app/evaluaciones"
              className="text-xs px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
            >
              Crear Evaluación
            </Link>
            <Link
              href="/app/planificacion-mensual"
              className="text-xs px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-medium"
            >
              Planificar Mes
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-3" data-testid="calendar-events-list">
          {filteredEvents.map((ev) => {
            // PROFEA-290: una fecha sin hora es local; como UTC se vería un día antes en Chile.
            const eventDate = new Date(ev.startDate.length === 10 ? `${ev.startDate}T00:00:00` : ev.startDate);
            const dateStr = !isNaN(eventDate.getTime())
              ? eventDate.toLocaleDateString("es-CL", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Fecha pendiente";

            return (
              <Card
                key={ev.id}
                className="hover:shadow-xs transition-all border-border/80"
                data-testid={`calendar-event-card-${ev.id}`}
              >
                <CardHeader className="py-3 px-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {getCategoryBadge(ev.category)}
                        <span className="text-xs text-muted-foreground font-medium">
                          {dateStr}
                        </span>
                        {ev.courseName && (
                          <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-md font-medium">
                            {ev.courseName}
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-sm font-bold text-foreground">
                        {ev.title}
                      </CardTitle>
                    </div>

                    {ev.linkHref && (
                      <Link
                        href={ev.linkHref}
                        className="text-xs text-primary hover:underline font-medium flex items-center gap-1 shrink-0"
                      >
                        Ver detalles <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                  {ev.description && (
                    <CardDescription className="text-xs text-muted-foreground/90 mt-1 line-clamp-2">
                      {ev.description}
                    </CardDescription>
                  )}
                </CardHeader>
              </Card>
            );
          })}
        </div>
      )}

      {/* Sync Instructions Modal */}
      {showSyncModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-card border border-border shadow-xl rounded-2xl max-w-lg w-full p-6 space-y-4 text-foreground relative">
            <button
              type="button"
              onClick={() => setShowSyncModal(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground p-1 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <CalendarIcon className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              <h3 className="font-bold text-lg">
                Cómo sincronizar con tu calendario
              </h3>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              El archivo <strong>.ics (iCalendar)</strong> de Profe A+ cumple estrictamente con el estándar <strong>RFC 5545</strong>, lo que permite abrirlo o importarlo en cualquier aplicación de calendario:
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-muted/40 rounded-xl border border-border/60 space-y-1">
                <span className="font-semibold text-foreground block">
                  1. Google Calendar (Web o Android):
                </span>
                <p className="text-muted-foreground">
                  Abre Google Calendar → Ajustes (engranaje) → <em>Importar y exportar</em> → Selecciona el archivo <code>.ics</code> descargado y haz clic en <em>Importar</em>.
                </p>
              </div>

              <div className="p-3 bg-muted/40 rounded-xl border border-border/60 space-y-1">
                <span className="font-semibold text-foreground block">
                  2. Microsoft Outlook (Windows, Mac o Web):
                </span>
                <p className="text-muted-foreground">
                  En Outlook, ve a <em>Calendario</em> → <em>Agregar calendario</em> → <em>Cargar desde archivo</em> y sube el archivo <code>.ics</code>.
                </p>
              </div>

              <div className="p-3 bg-muted/40 rounded-xl border border-border/60 space-y-1">
                <span className="font-semibold text-foreground block">
                  3. Apple Calendar (iPhone, iPad o Mac):
                </span>
                <p className="text-muted-foreground">
                  Haz doble clic en el archivo <code>.ics</code> descargado en tu Mac, o compártelo vía AirDrop a tu iPhone para añadir todos los eventos a tu calendario personal o escolar.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                onClick={() => setShowSyncModal(false)}
                className="font-medium"
              >
                Entendido
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
