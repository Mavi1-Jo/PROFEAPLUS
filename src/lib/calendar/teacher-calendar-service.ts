/**
 * PROFE A+ — Teacher Calendar Aggregator Service
 * Per Prompt Maestro v18 §169, GAP-P2-05
 *
 * Consolidates events from all teacher operational domains into a unified schedule:
 * 1. Evaluaciones programadas (fecha de aplicación, tipo, curso)
 * 2. Planificaciones mensuales (hitos de semanas, objetivos de aprendizaje)
 * 3. Tareas pedagógicas pendientes (plazos de entrega, prioridad)
 */

export type CalendarEventCategory = "EVALUACION" | "PLANIFICACION" | "TAREA";

export interface TeacherCalendarEvent {
  id: string;
  title: string;
  description: string;
  category: CalendarEventCategory;
  startDate: string; // ISO string
  endDate: string; // ISO string
  allDay: boolean;
  courseName?: string;
  level?: string;
  status?: string;
  priority?: "low" | "medium" | "high" | "urgent";
  linkHref?: string;
}

export interface EvaluationRecord {
  id: string;
  title: string;
  subject?: string | null;
  scheduled_date?: string | null;
  created_at: string;
  status?: string | null;
  courses?: { name?: string; level?: string } | null;
}

export interface MonthlyPlanWeekRecord {
  id: string;
  plan_id: string;
  week_number: number;
  week_label: string;
  proposed_objectives?: string | null;
  status?: string | null;
  created_at: string;
  monthly_plans?: {
    month_year?: string | null;
    subject?: string | null;
    courses?: { name?: string; level?: string } | null;
  } | null;
}

export interface TeacherTaskRecord {
  id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority?: string | null;
  status?: string | null;
  created_at: string;
  courses?: { name?: string } | null;
}

// PROFEA-91: estados en español, los mismos de la ficha de la evaluación.
const EVALUATION_STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  scheduled: "Programada",
  in_progress: "En progreso",
  grading: "Corrigiendo",
  incomplete: "Incompleta",
  closed: "Cerrada",
  archived: "Archivada",
};

/**
 * Maps database evaluation records into standard calendar events.
 */
export function mapEvaluationsToEvents(
  evaluations: EvaluationRecord[]
): TeacherCalendarEvent[] {
  return evaluations.map((ev) => {
    const date = ev.scheduled_date || ev.created_at;
    const courseName = ev.courses?.name;
    const subject = ev.subject || "Evaluación";

    return {
      id: `eval_${ev.id}`,
      title: `[Evaluación] ${ev.title}`,
      description: `Asignatura: ${subject}${courseName ? ` • Curso: ${courseName}` : ""} • Estado: ${EVALUATION_STATUS_LABELS[ev.status || "scheduled"] ?? "Programada"}`,
      category: "EVALUACION",
      startDate: date,
      endDate: date,
      allDay: true,
      courseName,
      level: ev.courses?.level,
      status: ev.status || "scheduled",
      linkHref: `/app/evaluaciones/${ev.id}`,
    };
  });
}

/**
 * Maps monthly plan week records into standard calendar events.
 */
export function mapPlanWeeksToEvents(
  planWeeks: MonthlyPlanWeekRecord[]
): TeacherCalendarEvent[] {
  return planWeeks.map((pw) => {
    const monthYear = pw.monthly_plans?.month_year; // e.g. "2026-04"
    let startDate = pw.created_at;

    if (monthYear && /^\d{4}-\d{2}$/.test(monthYear)) {
      const [yearStr, monthStr] = monthYear.split("-");
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10) - 1;
      // Approximate day based on week number (Week 1 = 1st, Week 2 = 8th, etc.)
      const day = Math.min(28, (pw.week_number - 1) * 7 + 1);
      startDate = new Date(Date.UTC(year, month, day, 9, 0, 0)).toISOString();
    }

    const courseName = pw.monthly_plans?.courses?.name;
    const subject = pw.monthly_plans?.subject || "Planificación";

    return {
      id: `plan_week_${pw.id}`,
      title: `[Plan] ${pw.week_label || `Semana ${pw.week_number}`}: ${subject}`,
      description: pw.proposed_objectives
        ? `Objetivos: ${pw.proposed_objectives}`
        : `Hito de planificación curricular • ${subject}${courseName ? ` • ${courseName}` : ""}`,
      category: "PLANIFICACION",
      startDate,
      endDate: startDate,
      allDay: true,
      courseName,
      status: pw.status || "pending",
      linkHref: `/app/planificacion-mensual/${pw.plan_id}`,
    };
  });
}

/**
 * Maps pending teacher tasks with due dates into standard calendar events.
 */
export function mapTasksToEvents(
  tasks: TeacherTaskRecord[]
): TeacherCalendarEvent[] {
  return tasks
    .filter((t) => t.due_date != null)
    .map((t) => {
      const dueDate = t.due_date!;
      const priority = (t.priority || "medium") as "low" | "medium" | "high" | "urgent";

      return {
        id: `task_${t.id}`,
        title: `[Tarea] ${t.title}`,
        description: t.description || "Tarea docente pendiente",
        category: "TAREA",
        startDate: dueDate,
        endDate: dueDate,
        allDay: true,
        courseName: t.courses?.name,
        status: t.status || "pending",
        priority,
        linkHref: "/app/pendientes",
      };
    });
}

/**
 * Combines and sorts all teacher events chronologically.
 */
export function consolidateTeacherEvents(
  evaluations: EvaluationRecord[],
  planWeeks: MonthlyPlanWeekRecord[],
  tasks: TeacherTaskRecord[]
): TeacherCalendarEvent[] {
  const allEvents = [
    ...mapEvaluationsToEvents(evaluations),
    ...mapPlanWeeksToEvents(planWeeks),
    ...mapTasksToEvents(tasks),
  ];

  return allEvents.sort((a, b) => {
    return new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
  });
}
