import type { DomainEventType } from "@/lib/automation/types";

/** Lista completa de eventos de dominio; el compilador exige actualizarla si el tipo cambia. */
const todos: Record<DomainEventType, true> = {
  "assessment.graded": true,
  "monthly_plan.approved": true,
  "pedagogical_report.approved": true,
  "test_prep.generated": true,
  "test_prep.created": true,
  "reinforcement.suggested": true,
  "resource.published": true,
  "meeting.scheduled": true,
  "absence.detected": true,
  "task.overdue": true,
  "low_performance.detected": true,
  "unit.completed": true,
  "incident.reported": true,
  "project.created": true,
  "syllabus.updated": true,
};

export const DOMAIN_EVENT_OPTIONS_FOR_TEST = Object.keys(todos);
