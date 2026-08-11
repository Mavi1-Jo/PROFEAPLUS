import { execSync } from "child_process";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

// Variables para el mock
let testSupabaseClient: SupabaseClient | null = null;

// Mock para Next.js y supabase/server en entorno Node/tsx
import Module from "module";
const originalRequire = (Module as unknown as { prototype: { require: (id: string) => unknown } }).prototype.require;
(Module as unknown as { prototype: { require: (id: string) => unknown } }).prototype.require = function (id: string) {
  if (id.includes("supabase/server")) {
    console.log("Required supabase/server:", id, !!testSupabaseClient);
  }
  if (id === "next/headers") {
    return { cookies: () => ({ getAll: () => [], setAll: () => {}, get: () => null }) };
  }
  if (id === "next/cache") {
    return { revalidatePath: () => {} };
  }
  if (id.includes("lib/supabase/server") && testSupabaseClient) {
    return { createClient: () => testSupabaseClient };
  }
  return originalRequire.call(this, id);
};

// Utility assertions
function expectTrue(condition: boolean, msg: string) {
  if (!condition) throw new Error(`Assertion failed: ${msg}`);
}
function expectDefined(val: unknown, msg: string) {
  if (val === undefined || val === null) throw new Error(`Assertion failed: ${msg} is undefined`);
}
function expectEqual(actual: unknown, expected: unknown, msg: string) {
  if (actual !== expected) throw new Error(`Assertion failed: ${msg} (expected ${expected}, got ${actual})`);
}

async function runTests() {
  const statusOut = execSync("npx supabase status --output json", { encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] });
  const status = JSON.parse(statusOut);
  
  const supabaseUrl = status.API_URL;
  const supabaseKey = status.SERVICE_ROLE_KEY;
  const anonKey = status.ANON_KEY;
  
  if (!supabaseUrl.includes("127.0.0.1") && !supabaseUrl.includes("localhost")) {
    throw new Error("ABORT: Tests must run against LOCAL Supabase only.");
  }
  
  process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;

  const adminClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const testEmail = `test_${Date.now()}@example.com`;
  const { data: signUpData, error: signUpErr } = await adminClient.auth.signUp({
    email: testEmail,
    password: "password123",
  });
  if (signUpErr) throw new Error("SignUp error: " + signUpErr.message);
  const teacherAId = signUpData.user!.id;

  const crypto = await import("crypto");
  const randomUUID = crypto.randomUUID;
  const courseId = randomUUID();
  const studentId = randomUUID();
  const evaluationId = randomUUID();

  const pg = await import("pg");
  const pgClient = new pg.Client({ connectionString: status.DB_URL });
  await pgClient.connect();
  
  await pgClient.query(
    `INSERT INTO public.courses (id, user_id, name, level) VALUES ($1, $2, 'Course A', '1')`,
    [courseId, teacherAId],
  );
  await pgClient.query(
    `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'Student', 'A')`,
    [studentId, teacherAId, courseId],
  );
  await pgClient.query(
    `INSERT INTO public.evaluations (id, user_id, course_id, title, max_score) VALUES ($1, $2, $3, 'Eval A', 10)`,
    [evaluationId, teacherAId, courseId],
  );
  await pgClient.query(
    `INSERT INTO public.evaluation_students (id, user_id, evaluation_id, student_id, course_id) VALUES ($1, $2, $3, $4, $5)`,
    [randomUUID(), teacherAId, evaluationId, studentId, courseId],
  );
  await pgClient.end();

  const supabase: SupabaseClient = createClient(supabaseUrl, anonKey);
  testSupabaseClient = supabase;
  
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: testEmail,
    password: "password123"
  });
  if (signInErr) throw new Error("SignIn error: " + signInErr.message);

  const { createRubric, updateRubric } = await import("../../src/app/actions/rubrics");
  const { saveAssessment } = await import("../../src/app/actions/assessments");
  const { saveDocument } = await import("../../src/app/actions/documents");
  const { saveStudentMemory, approveMemory } = await import("../../src/app/actions/memory");
  const { getTeacherRubric } = await import("../../src/app/actions/rubrics-persistence");
  const { getGradingRecord, approveGradingRecord, updateGradingReview } = await import("../../src/app/actions/grading-persistence");
  const { getPedagogicalReport, archivePedagogicalReport } = await import("../../src/app/actions/reports-persistence");
  const { getStudentMemory, archiveStudentMemory, updateStudentMemoryDraft } = await import("../../src/app/actions/memory-persistence");


  const { data: { session } } = await supabase.auth.getSession();
  console.log("Session active:", !!session);

  console.log("Testing Rubric lifecycle...");
  const res = await createRubric("Test Integration Rubric", [
    { name: "C1", description: "Desc", maxPoints: 10 }
  ]);
  if (!res.success) {
    console.error("createRubric res:", res);
  }
  expectTrue(res.success === true, "createRubric success");
  const rubricId = res.id!;
  expectDefined(rubricId, "rubricId");

  const reloaded = await getTeacherRubric(rubricId);
  expectTrue(reloaded.ok, "reloaded ok");
  if (!reloaded.ok) throw new Error("not ok");
  expectEqual(reloaded.data.title, "Test Integration Rubric", "title match");
  expectEqual(reloaded.data.status, "draft", "status draft");

  const updateRes = await updateRubric(rubricId, "Updated Rubric", [
    { name: "C2", description: "D", maxPoints: 5 }
  ]);
  expectTrue(updateRes.success === true, "updateRubric success");
  
  const reloaded2 = await getTeacherRubric(rubricId);
  if (!reloaded2.ok) throw new Error("not ok");
  expectEqual(reloaded2.data.title, "Updated Rubric", "title match");
  expectEqual(reloaded2.data.total_score, 5, "score match");

  console.log("Testing Grading lifecycle...");
  let gradingRes;
  try {
    gradingRes = await saveAssessment({
      courseId,
      studentId,
      evaluationId,
      rubricId: null,
      title: "Test Grading",
      inputText: "Response",
      aiSuggestionJson: { score: 7 },
      finalGrade: "6.5"
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("saveAssessment failed:", msg);
    throw err;
  }
  expectTrue(gradingRes.success === true, "saveAssessment success");
  const gradingId = gradingRes.id!;

  const reloadedGrading = await getGradingRecord(gradingId);
  expectTrue(reloadedGrading.ok, "reloadedGrading ok");
  if (!reloadedGrading.ok) throw new Error("not ok");
  expectEqual(reloadedGrading.data.status, "draft", "grading draft");

  const reviewRes = await updateGradingReview(gradingId, { teacherEditedFeedback: "Good" });
  expectTrue(reviewRes.ok, "updateGradingReview success");

  const approveGradingRes = await approveGradingRecord(gradingId, { approvedScore: 6.5 });
  expectTrue(approveGradingRes.ok === true, "approveGradingRecord success");

  const finalGrading = await getGradingRecord(gradingId);
  if (!finalGrading.ok) throw new Error("not ok");
  expectEqual(finalGrading.data.status, "approved", "grading approved");
  expectEqual(finalGrading.data.approved_score, 6.5, "score matches");

  console.log("Testing Document lifecycle...");
  const docRes = await saveDocument({
    courseId,
    studentId,
    docType: "informe_conductual",
    outputText: "Draft content"
  });
  expectTrue(docRes.success === true, "saveDocument success");
  const reportId = docRes.id!;

  const reloadedDoc = await getPedagogicalReport(reportId);
  expectTrue(reloadedDoc.ok, "reloadedDoc ok");
  if (!reloadedDoc.ok) throw new Error("not ok");
  expectEqual(reloadedDoc.data.status, "approved", "doc approved"); 
  expectEqual(reloadedDoc.data.teacher_edited_content, "Draft content", "content match");

  const archiveDocRes = await archivePedagogicalReport(reportId);
  expectTrue(archiveDocRes.ok === true, "archivePedagogicalReport success");
  
  const finalDoc = await getPedagogicalReport(reportId);
  if (!finalDoc.ok) throw new Error("not ok");
  expectEqual(finalDoc.data.status, "archived", "doc archived");

  console.log("Testing Memory lifecycle...");
  const memRes = await saveStudentMemory(studentId, { evolution: "Good" });
  const memoryId = memRes.id!;
  expectDefined(memoryId, "memoryId");

  const reloadedMem = await getStudentMemory(memoryId);
  expectTrue(reloadedMem.ok, "reloadedMem ok");
  if (!reloadedMem.ok) throw new Error("not ok");
  expectEqual(reloadedMem.data.status, "draft", "mem draft");

  const updateMemRes = await updateStudentMemoryDraft(memoryId, { teacherEditedContent: "Good memory" });
  expectTrue(updateMemRes.ok === true, "updateStudentMemoryDraft success");

  const approveMemRes = await approveMemory(memoryId);
  expectTrue(approveMemRes.success === true, "approveMemory success");

  const reloadedMem2 = await getStudentMemory(memoryId);
  if (!reloadedMem2.ok) throw new Error("not ok");
  expectEqual(reloadedMem2.data.status, "approved", "mem approved");

  const archiveMemRes = await archiveStudentMemory(memoryId);
  expectTrue(archiveMemRes.ok === true, "archiveStudentMemory success");
  
  const reloadedMem3 = await getStudentMemory(memoryId);
  if (!reloadedMem3.ok) throw new Error("not ok");
  expectEqual(reloadedMem3.data.status, "archived", "mem archived");

  console.log("Testing Tenant Isolation...");
  const res1 = await createRubric("User 1 Rubric", [{ name: "C1", description: "D1", maxPoints: 10 }]);
  const rubricIdIso = res1.id!;
  
  const testEmail2 = `test2_${Date.now()}@example.com`;
  await adminClient.auth.signUp({
    email: testEmail2,
    password: "password123"
  });

  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({
    email: testEmail2,
    password: "password123"
  });
  testSupabaseClient = supabase;

  const getRes = await getTeacherRubric(rubricIdIso);
  expectTrue(getRes.ok === false, "User 2 cannot get User 1 rubric");

  let updateFailed = false;
  try {
    await updateRubric(rubricIdIso, "Hacked", []);
  } catch {
    updateFailed = true;
  }
  expectTrue(updateFailed, "User 2 cannot update User 1 rubric");

  await supabase.auth.signOut();
  
  console.log("All integration tests passed.");
}

runTests().catch((e: unknown) => {
  const errorMsg = e instanceof Error ? e.message : String(e);
  console.error("Test failed:", errorMsg);
  process.exit(1);
});
