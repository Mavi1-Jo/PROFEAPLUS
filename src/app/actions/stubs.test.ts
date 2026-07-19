import { createRubric, deleteRubric } from "./rubrics";
import { saveAssessment } from "./assessments";
import { saveDocument, deleteDocument } from "./documents";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`TEST FAILED: ${message} | Expected: ${expected}, Actual: ${actual}`);
  }
}

async function runTests() {
  console.log("Running Stubs and Honest UI tests...");

  // Rubrics
  const rubricSaved = await createRubric("test", []);
  assertEqual(rubricSaved.success, undefined, "createRubric should not return success");
  assertEqual(rubricSaved.error?.includes("No pudimos guardar este contenido todavía"), true, "createRubric should return honest error");

  try {
    await deleteRubric("id");
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual((error as Error).message.includes("No pudimos guardar este contenido todavía"), true, "deleteRubric should return honest error");
  }

  // Assessments
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveAssessment({} as any);
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual((error as Error).message.includes("No pudimos guardar este contenido todavía"), true, "saveAssessment should return honest error");
  }

  // Documents
  try {
    await saveDocument({ courseId: "", studentId: "", docType: "", outputText: "" });
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual((error as Error).message.includes("No pudimos guardar este contenido todavía"), true, "saveDocument should return honest error");
  }

  try {
    await deleteDocument("id");
    throw new Error("Should have thrown");
  } catch (error: unknown) {
    assertEqual((error as Error).message.includes("No pudimos guardar este contenido todavía"), true, "deleteDocument should return honest error");
  }

  console.log("Stubs and Honest UI tests passed! ✅");
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
