import { describe, it, expect } from "vitest";
import {
  normalizeCourseLabel,
  createStudentAlias,
  buildStudentAliasMap,
  stripTeacherOnlyFieldsForAi,
} from "@/lib/student-privacy/student-alias";

describe("Student Privacy Alias Contracts", () => {
  it("normalizes course labels correctly across formats", () => {
    expect(normalizeCourseLabel("4° Básico B")).toBe("4B");
    expect(normalizeCourseLabel("4 básico b")).toBe("4B");
    expect(normalizeCourseLabel("4-B")).toBe("4B");
    expect(normalizeCourseLabel("Tercero medio A")).toBe("Curso");
    expect(normalizeCourseLabel(null)).toBe("Curso");
  });

  it("creates padded deterministic student aliases", () => {
    expect(createStudentAlias({ courseLabel: "4B", index: 1 })).toBe("Estudiante 4B-001");
    expect(createStudentAlias({ courseLabel: "Curso", index: 12 })).toBe("Estudiante Curso-012");
  });

  it("builds a deterministic alias map sorted by studentId and provides reversible lookups", () => {
    const map = buildStudentAliasMap([
      {
        studentId: "student-demo-2",
        displayName: "Estudiante Demo Dos RUT 11.111.111-1",
        courseName: "4° Básico B",
      },
      {
        studentId: "student-demo-1",
        displayName: "Estudiante Demo Uno",
        courseName: "4° Básico B",
      },
    ]);

    const records = map.records;
    expect(records.length).toBe(2);
    expect(records[0].studentId).toBe("student-demo-1");
    expect(records[0].safeAlias).toBe("Estudiante 4B-001");
    expect(records[1].studentId).toBe("student-demo-2");
    expect(records[1].safeAlias).toBe("Estudiante 4B-002");

    expect(map.getAliasByStudentId("student-demo-1")).toBe("Estudiante 4B-001");
    expect(map.getStudentIdByAlias("Estudiante 4B-002")).toBe("student-demo-2");

    const aiAliases = map.toAiSafeAliases();
    expect(aiAliases).toEqual(["Estudiante 4B-001", "Estudiante 4B-002"]);

    const safePayload = stripTeacherOnlyFieldsForAi(records);
    expect(safePayload.length).toBe(2);
    expect((safePayload[0] as Record<string, unknown>).teacherDisplayName).toBeUndefined();
    expect((safePayload[0] as Record<string, unknown>).studentId).toBeUndefined();
    expect(safePayload[0].safeAlias).toBe("Estudiante 4B-001");
    expect(safePayload[0].courseLabel).toBe("4B");
  });
});
