import { describe, it, expect } from "vitest";
import {
  normalizeCourseLabel,
  createStudentAlias,
  buildStudentAliasMap,
  stripTeacherOnlyFieldsForAi
} from "./student-alias";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

function runTests() {
  console.log("Running student-alias tests...");

  // 1. normalizeCourseLabel
  assertEqual(normalizeCourseLabel("4° Básico B"), "4B", "normalizeCourseLabel handles ° and text");
  assertEqual(normalizeCourseLabel("4 básico b"), "4B", "normalizeCourseLabel handles lowercase b");
  assertEqual(normalizeCourseLabel("4-B"), "4B", "normalizeCourseLabel handles -");
  assertEqual(normalizeCourseLabel("Tercero medio A"), "Curso", "normalizeCourseLabel returns Curso when no number");
  assertEqual(normalizeCourseLabel(null), "Curso", "normalizeCourseLabel handles null");

  // 2. createStudentAlias
  assertEqual(
    createStudentAlias({ courseLabel: "4B", index: 1 }),
    "Estudiante 4B-001",
    "createStudentAlias uses default prefix and pads index"
  );
  assertEqual(
    createStudentAlias({ courseLabel: "Curso", index: 12 }),
    "Estudiante Curso-012",
    "createStudentAlias pads index"
  );

  // 3. buildStudentAliasMap
  const map = buildStudentAliasMap([
    {
      studentId: "student-demo-2",
      displayName: "Estudiante Demo Dos RUT 11.111.111-1",
      courseName: "4° Básico B"
    },
    {
      studentId: "student-demo-1",
      displayName: "Estudiante Demo Uno",
      courseName: "4° Básico B"
    }
  ]);

  // Order should be deterministically sorted by studentId (demo-1, then demo-2)
  const records = map.records;
  assertEqual(records.length, 2, "Map contains 2 records");
  assertEqual(records[0].studentId, "student-demo-1", "Records are sorted by studentId");
  assertEqual(records[0].safeAlias, "Estudiante 4B-001", "Alias 1 uses correct index based on sort");
  assertEqual(records[1].studentId, "student-demo-2", "Second student is demo-2");
  assertEqual(records[1].safeAlias, "Estudiante 4B-002", "Alias 2 uses correct index based on sort");

  // 4. mapping logic
  assertEqual(map.getAliasByStudentId("student-demo-1"), "Estudiante 4B-001", "getAliasByStudentId works");
  assertEqual(map.getStudentIdByAlias("Estudiante 4B-002"), "student-demo-2", "getStudentIdByAlias works");
  
  // 5. toAiSafeAliases
  const aiAliases = map.toAiSafeAliases();
  assertEqual(aiAliases.length, 2, "toAiSafeAliases returns 2 aliases");
  assertEqual(aiAliases[0], "Estudiante 4B-001", "toAiSafeAliases returns strings");

  // 6. stripTeacherOnlyFieldsForAi
  const safePayload = stripTeacherOnlyFieldsForAi(records);
  assertEqual(safePayload.length, 2, "stripTeacherOnlyFieldsForAi returns 2 objects");
  assertEqual((safePayload[0] as Record<string, unknown>).teacherDisplayName, undefined, "teacherDisplayName is stripped");
  assertEqual((safePayload[0] as Record<string, unknown>).studentId, undefined, "studentId is stripped");
  assertEqual(safePayload[0].safeAlias, "Estudiante 4B-001", "safeAlias is preserved");
  assertEqual(safePayload[0].courseLabel, "4B", "courseLabel is preserved");

  console.log("All tests passed! ✅");
}

describe("student-alias", () => {
  it("runs all test assertions", async () => {
    await runTests();
  });
});
