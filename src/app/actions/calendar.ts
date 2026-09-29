"use server";

import { createClient } from "@/lib/supabase/server";
import {
  consolidateTeacherEvents,
  type TeacherCalendarEvent,
  type EvaluationRecord,
  type MonthlyPlanWeekRecord,
  type TeacherTaskRecord,
} from "@/lib/calendar/teacher-calendar-service";
import { generateIcsCalendar } from "@/lib/calendar/ics-exporter";
import { safeErrorInfo } from "@/lib/ai/user-facing-error";

export interface GetCalendarEventsResult {
  success: boolean;
  events: TeacherCalendarEvent[];
  error?: string;
}

export interface ExportIcsResult {
  success: boolean;
  filename: string;
  mimeType: string;
  content: string;
  eventCount: number;
  error?: string;
}

/**
 * Retrieves all scheduled evaluations, monthly planning weeks, and pending tasks.
 */
export async function getTeacherCalendarEvents(): Promise<GetCalendarEventsResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: true,
        events: [],
      };
    }

    // 1. Fetch evaluations
    const { data: evaluationsData, error: evalError } = await supabase
      .from("evaluations")
      .select("id, title, subject, scheduled_date, created_at, status, courses:course_id(name, level)")
      .eq("user_id", user.id)
      .neq("status", "archived")
      .order("created_at", { ascending: false })
      .limit(50);

    if (evalError) console.error("[Calendar] Evaluations query error:", safeErrorInfo(evalError));

    // 2. Fetch monthly plan weeks
    const { data: planWeeksData, error: planError } = await supabase
      .from("monthly_plan_weeks")
      .select("id, plan_id, week_number, week_label, proposed_objectives, status, created_at, monthly_plans:plan_id(month_year, subject, courses:course_id(name, level))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (planError) console.error("[Calendar] Plan weeks query error:", safeErrorInfo(planError));

    // 3. Fetch pending tasks with due dates
    const { data: tasksData, error: taskError } = await supabase
      .from("teacher_tasks")
      .select("id, title, description, due_date, priority, status, created_at, courses:course_id(name)")
      .eq("user_id", user.id)
      .not("due_date", "is", null)
      .neq("status", "done")
      .order("due_date", { ascending: true })
      .limit(50);

    if (taskError) console.error("[Calendar] Tasks query error:", safeErrorInfo(taskError));

    const evaluations = (evaluationsData || []) as unknown as EvaluationRecord[];
    const planWeeks = (planWeeksData || []) as unknown as MonthlyPlanWeekRecord[];
    const tasks = (tasksData || []) as unknown as TeacherTaskRecord[];

    const events = consolidateTeacherEvents(evaluations, planWeeks, tasks);

    return {
      success: true,
      events,
    };
  } catch (err: unknown) {
    console.error("[Calendar] Unexpected error fetching events:", safeErrorInfo(err));
    return {
      success: false,
      events: [],
      error: "Error al cargar los eventos del calendario",
    };
  }
}

/**
 * Generates an RFC 5545 iCalendar (.ics) export for the authenticated teacher.
 */
export async function exportTeacherCalendarIcsAction(): Promise<ExportIcsResult> {
  try {
    const { success, events, error } = await getTeacherCalendarEvents();

    if (!success) {
      return {
        success: false,
        filename: "",
        mimeType: "",
        content: "",
        eventCount: 0,
        error: error || "No se pudieron obtener los eventos para exportar",
      };
    }

    const icsContent = generateIcsCalendar(
      events.map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        category: e.category,
        startDate: e.startDate,
        endDate: e.endDate,
        allDay: e.allDay,
        location: e.courseName ? `Curso: ${e.courseName}` : "Colegio",
        url: e.linkHref ? `https://profea.cl${e.linkHref}` : undefined,
      }))
    );

    const filename = `profea_calendario_docente_${new Date().toISOString().slice(0, 10)}.ics`;

    return {
      success: true,
      filename,
      mimeType: "text/calendar;charset=utf-8;",
      content: icsContent,
      eventCount: events.length,
    };
  } catch (err: unknown) {
    console.error("[Calendar] Unexpected error generating ICS export:", safeErrorInfo(err));
    return {
      success: false,
      filename: "",
      mimeType: "",
      content: "",
      eventCount: 0,
      error: "Error interno al generar el archivo .ics",
    };
  }
}
