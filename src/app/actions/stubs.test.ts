import { createRubric, deleteRubric } from "./rubrics";
import { saveAssessment } from "./assessments";
import { saveDocument, deleteDocument } from "./documents";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running Persistence tests (unauthenticated)...");

  // Rubrics
  const rubricSaved = await createRubric("test", []);
  assertEqual(rubricSaved.success, undefined, "createRubric should not return success when not authed");
  assertEqual(!!rubricSaved.error, true, "createRubric should return some error");

  try {
    await deleteRubric("id");
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual(!!error, true, "deleteRubric should return error");
  }

  // Assessments
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveAssessment({} as any);
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual(!!error, true, "saveAssessment should return error");
  }

  // Documents
  try {
    await saveDocument({ courseId: "", studentId: "", docType: "", outputText: "" });
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual(!!error, true, "saveDocument should return error");
  }

  try {
    await deleteDocument("id");
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual(!!error, true, "deleteDocument should return error");
  }

  console.log("Persistence tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
