// @vitest-environment jsdom
/**
 * PROFEA-290 — las fechas sin hora (evaluaciones y tareas) no se muestran un día antes
 * en zonas horarias al oeste de Greenwich, como Chile.
 */
import React from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/app/actions/calendar", () => ({ exportTeacherCalendarIcsAction: vi.fn() }));

import { TeacherCalendarView } from "@/components/calendar/teacher-calendar-view";
import { mapTasksToEvents } from "@/lib/calendar/teacher-calendar-service";

const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/Santiago";
});
afterAll(() => {
  process.env.TZ = originalTz;
});
afterEach(cleanup);

describe("PROFEA-290: fecha de un evento de día completo", () => {
  it("muestra el mismo día que se guardó", () => {
    expect(new Date("2026-12-28").getDate()).toBe(27); // confirma que la zona está al oeste de UTC
    const events = mapTasksToEvents([
      { id: "t1", title: "Entregar notas", due_date: "2026-12-28", created_at: "2026-12-01T12:00:00Z" },
    ]);

    render(<TeacherCalendarView initialEvents={events} isAuthenticated />);

    const card = screen.getByTestId("calendar-event-card-task_t1");
    expect(card.textContent).toMatch(/28 (de )?dic/);
  });
});
