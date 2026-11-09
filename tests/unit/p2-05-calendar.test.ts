import { describe, it, expect, vi } from "vitest";
import {
  escapeIcsText,
  formatIcsDate,
  formatIcsDateTime,
  generateIcsCalendar,
  type CalendarEventInput,
} from "@/lib/calendar/ics-exporter";
import {
  mapEvaluationsToEvents,
  mapPlanWeeksToEvents,
  mapTasksToEvents,
  consolidateTeacherEvents,
  type EvaluationRecord,
  type MonthlyPlanWeekRecord,
  type TeacherTaskRecord,
} from "@/lib/calendar/teacher-calendar-service";
import {
  getTeacherCalendarEvents,
  exportTeacherCalendarIcsAction,
} from "@/app/actions/calendar";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

import { createClient } from "@/lib/supabase/server";

describe("P2-05 Teacher Calendar & ICS Export Unit Tests", () => {
  describe("RFC 5545 iCalendar Exporter Utilities", () => {
    it("escapes special characters strictly per RFC 5545", () => {
      const input = "Texto con coma, punto y coma; barra \\ y salto\nde línea";
      const escaped = escapeIcsText(input);
      expect(escaped).toBe(
        "Texto con coma\\, punto y coma\\; barra \\\\ y salto\\nde línea"
      );
    });

    it("handles null and empty text gracefully", () => {
      expect(escapeIcsText(null)).toBe("");
      expect(escapeIcsText("")).toBe("");
    });

    it("formats dates and datetimes in UTC RFC 5545 format", () => {
      const fixedDate = new Date("2026-04-15T14:30:00.000Z");
      expect(formatIcsDate(fixedDate)).toBe("20260415");
      expect(formatIcsDateTime(fixedDate)).toBe("20260415T143000Z");
    });

    it("generates a valid VCALENDAR payload with VEVENT components", () => {
      const events: CalendarEventInput[] = [
        {
          id: "ev1",
          title: "Evaluación Historia",
          description: "Prueba coeficiente 1 de Historia",
          category: "EVALUACION",
          startDate: "2026-05-10T10:00:00Z",
          endDate: "2026-05-10T11:30:00Z",
          allDay: false,
          location: "Sala 12",
        },
        {
          id: "ev2",
          title: "Semana 2: Fracciones",
          description: "Objetivo de aprendizaje OA 05",
          category: "PLANIFICACION",
          startDate: "2026-05-11",
          allDay: true,
        },
      ];

      const ics = generateIcsCalendar(events, "Calendario Profe A+");

      expect(ics).toContain("BEGIN:VCALENDAR");
      expect(ics).toContain("VERSION:2.0");
      expect(ics).toContain("PRODID:-//Profe A+//Calendario Docente V1.0//ES");
      expect(ics).toContain("X-WR-CALNAME:Calendario Profe A+");
      expect(ics).toContain("BEGIN:VEVENT");
      expect(ics).toContain("UID:ev1@profea.cl");
      expect(ics).toContain("SUMMARY:Evaluación Historia");
      expect(ics).toContain("CATEGORIES:EVALUACION");
      expect(ics).toContain("DTSTART:20260510T100000Z");
      expect(ics).toContain("DTEND:20260510T113000Z");
      expect(ics).toContain("UID:ev2@profea.cl");
      expect(ics).toContain("DTSTART;VALUE=DATE:20260511");
      expect(ics).toContain("END:VCALENDAR");
    });
  });

  describe("Calendar Aggregator Service", () => {
    const mockEvaluations: EvaluationRecord[] = [
      {
        id: "eval-1",
        title: "Control Matemáticas",
        subject: "Matemática",
        scheduled_date: "2026-06-01T12:00:00Z",
        created_at: "2026-05-20T00:00:00Z",
        status: "scheduled",
        courses: { name: "2° Medio A", level: "Media" },
      },
    ];

    const mockPlanWeeks: MonthlyPlanWeekRecord[] = [
      {
        id: "pw-1",
        plan_id: "plan-1",
        week_number: 1,
        week_label: "Semana 1: Ecuaciones",
        proposed_objectives: "Resolver ecuaciones lineales",
        status: "approved",
        created_at: "2026-05-25T00:00:00Z",
        monthly_plans: {
          month_year: "2026-06",
          subject: "Matemática",
          courses: { name: "2° Medio A" },
        },
      },
    ];

    const mockTasks: TeacherTaskRecord[] = [
      {
        id: "task-1",
        title: "Enviar citación de apoderado",
        description: "Reunión con apoderado de Pedro",
        due_date: "2026-05-30T16:00:00Z",
        priority: "high",
        status: "pending",
        created_at: "2026-05-28T00:00:00Z",
        courses: { name: "2° Medio A" },
      },
      {
        id: "task-without-date",
        title: "Revisar cuaderno",
        due_date: null,
        created_at: "2026-05-28T00:00:00Z",
      },
    ];

    it("maps evaluations into EVALUACION calendar events", () => {
      const events = mapEvaluationsToEvents(mockEvaluations);
      expect(events).toHaveLength(1);
      expect(events[0].id).toBe("eval_eval-1");
      expect(events[0].category).toBe("EVALUACION");
      expect(events[0].courseName).toBe("2° Medio A");
      expect(events[0].linkHref).toBe("/app/evaluaciones/eval-1");
    });

    it("maps plan weeks into PLANIFICACION calendar events", () => {
      const events = mapPlanWeeksToEvents(mockPlanWeeks);
      expect(events).toHaveLength(1);
      expect(events[0].id).toBe("plan_week_pw-1");
      expect(events[0].category).toBe("PLANIFICACION");
      expect(events[0].title).toContain("Semana 1");
    });

    it("maps tasks into TAREA calendar events ignoring tasks without due dates", () => {
      const events = mapTasksToEvents(mockTasks);
      expect(events).toHaveLength(1);
      expect(events[0].id).toBe("task_task-1");
      expect(events[0].category).toBe("TAREA");
      expect(events[0].priority).toBe("high");
    });

    it("consolidates and sorts all events chronologically", () => {
      const consolidated = consolidateTeacherEvents(
        mockEvaluations,
        mockPlanWeeks,
        mockTasks
      );
      expect(consolidated).toHaveLength(3);
      // Chronological order: task-1 (May 30) -> plan-1 (June 1) -> eval-1 (June 1)
      const dates = consolidated.map((e) => new Date(e.startDate).getTime());
      expect(dates[0]).toBeLessThanOrEqual(dates[1]);
      expect(dates[1]).toBeLessThanOrEqual(dates[2]);
    });
  });

  describe("Server Actions: getTeacherCalendarEvents & exportTeacherCalendarIcsAction", () => {
    it("returns empty array when unauthenticated without throwing", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        },
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const res = await getTeacherCalendarEvents();
      expect(res.success).toBe(true);
      expect(res.events).toEqual([]);
    });

    it("generates ICS calendar export successfully", async () => {
      vi.mocked(createClient).mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "user_docente_cal" } },
          }),
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              neq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({ data: [] }),
                }),
              }),
              not: vi.fn().mockReturnValue({
                neq: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [] }),
                  }),
                }),
              }),
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [] }),
              }),
            }),
          }),
        }),
      } as unknown as Awaited<ReturnType<typeof createClient>>);

      const res = await exportTeacherCalendarIcsAction();
      expect(res.success).toBe(true);
      expect(res.filename).toMatch(/profea_calendario_docente_.*\.ics/);
      expect(res.mimeType).toBe("text/calendar;charset=utf-8;");
      expect(res.content).toContain("BEGIN:VCALENDAR");
      expect(res.content).toContain("END:VCALENDAR");
    });
  });
});
