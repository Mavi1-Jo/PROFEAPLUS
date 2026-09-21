/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * PROFE A+ — Early Warning Evaluator Unit Tests
 * Per Prompt Maestro v18 §180, SRC02.MF09, SRC02.MF05, SRC10.SOL.MISUSE
 *
 * Tests:
 * 1. Multi-factor gating invariant (min 2 flagged sources required).
 * 2. Conservative degradation on single-factor (single bad grade or single absence).
 * 3. Explainability factor generation (labels, details, attention level).
 * 4. Non-stigmatizing neutral language (Prioritario, Atención, Seguimiento).
 */

import { describe, it, expect } from "vitest";
import {
  evaluateEarlyWarningSignalsForTeacher,
  type EarlyWarningAlertMetadata,
} from "../../src/lib/early-warning/early-warning-evaluator";

describe("Early Warning Evaluator Unit Tests", () => {
  const teacherId = "00000000-0000-4000-a000-000000000001";
  const courseId = "00000000-0000-4000-b000-000000000001";
  const studentMultiId = "00000000-0000-4000-c000-000000000001";
  const studentSingleId = "00000000-0000-4000-c000-000000000002";

  function createQueryBuilder(resolveData: any) {
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      in: () => builder,
      single: () => Promise.resolve({ data: resolveData, error: null }),
      then: (resolve: any) => Promise.resolve({ data: resolveData, error: null }).then(resolve),
    };
    return builder;
  }

  it("should trigger multi-factor alert when BOTH academic performance AND attendance are flagged (>= 2 sources)", async () => {
    const insertedAlerts: any[] = [];
    const mockSupabase: any = {
      from: (table: string) => {
        if (table === "students") {
          return createQueryBuilder([
            {
              id: studentMultiId,
              course_id: courseId,
              first_name: "Lucas",
              last_name: "Gómez",
              courses: { id: courseId, name: "4° Básico" },
            },
          ]);
        }
        if (table === "gradebook_entries") {
          // Average: 3.2 (< 4.0 failing, 2 low grades)
          return createQueryBuilder([{ grade_numeric: 3.0 }, { grade_numeric: 3.4 }]);
        }
        if (table === "evaluation_students") {
          // 2 absences out of 3 sessions (67% absence)
          return createQueryBuilder([
            { attendance_status: "absent" },
            { attendance_status: "absent" },
            { attendance_status: "present" },
          ]);
        }
        if (table === "teacher_tasks") {
          return createQueryBuilder([]);
        }
        if (table === "alerts") {
          const b: any = {
            select: () => b,
            eq: () => b,
            single: () => Promise.resolve({ data: null, error: null }),
            insert: (row: any) => {
              insertedAlerts.push(row);
              return Promise.resolve({ data: row, error: null });
            },
            update: () => b,
          };
          return b;
        }
        return createQueryBuilder([]);
      },
    };

    const result = await evaluateEarlyWarningSignalsForTeacher(mockSupabase, teacherId);

    expect(result.studentsEvaluated).toBe(1);
    expect(result.alertsCreated).toBe(1);
    expect(insertedAlerts.length).toBe(1);

    const alert = insertedAlerts[0];
    expect(alert.alert_type).toBe("multi_factor_risk");
    expect(alert.student_id).toBe(studentMultiId);
    expect(["warning", "critical"]).toContain(alert.severity);

    const metadata: EarlyWarningAlertMetadata = alert.metadata;
    expect(metadata.isMultiFactor).toBe(true);
    expect(metadata.flaggedSourcesCount).toBeGreaterThanOrEqual(2);
    expect(metadata.factors.length).toBeGreaterThanOrEqual(2);
    expect(metadata.attentionLabel).toBeDefined();

    // Verify non-stigmatizing language
    expect(alert.title).not.toMatch(/problem[aá]tico|malo|fracaso|incapaz/i);
    expect(alert.description).toContain("Factores detectados");
  });

  it("should NOT trigger multi-factor alert when only a SINGLE factor is adverse (conservative degradation)", async () => {
    const insertedAlerts: any[] = [];
    const mockSupabase: any = {
      from: (table: string) => {
        if (table === "students") {
          return createQueryBuilder([
            {
              id: studentSingleId,
              course_id: courseId,
              first_name: "Camila",
              last_name: "Pérez",
              courses: { id: courseId, name: "4° Básico" },
            },
          ]);
        }
        if (table === "gradebook_entries") {
          // Average 4.5: one low grade (3.5), but other is good (5.5) -> passing average
          return createQueryBuilder([{ grade_numeric: 3.5 }, { grade_numeric: 5.5 }]);
        }
        if (table === "evaluation_students") {
          // Perfect attendance (100% present)
          return createQueryBuilder([{ attendance_status: "present" }, { attendance_status: "present" }]);
        }
        if (table === "teacher_tasks") {
          return createQueryBuilder([]);
        }
        if (table === "alerts") {
          const b: any = {
            select: () => b,
            eq: () => b,
            single: () => Promise.resolve({ data: null, error: null }),
            insert: (row: any) => {
              insertedAlerts.push(row);
              return Promise.resolve({ data: row, error: null });
            },
            update: () => b,
          };
          return b;
        }
        return createQueryBuilder([]);
      },
    };

    const result = await evaluateEarlyWarningSignalsForTeacher(mockSupabase, teacherId);

    expect(result.studentsEvaluated).toBe(1);
    // Invariant §180: Single factor cannot trigger multi-factor alert!
    expect(result.alertsCreated).toBe(0);
    expect(insertedAlerts.length).toBe(0);
  });
});
