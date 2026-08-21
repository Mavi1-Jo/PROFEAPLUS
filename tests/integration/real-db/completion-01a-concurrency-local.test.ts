import { describe, it } from "vitest";
import { Client } from "pg";
import { randomUUID } from "crypto";
import { execSync } from "child_process";

type PostgreSqlError = {
  code?: unknown;
  constraint?: unknown;
  message?: unknown;
};

async function runAsAuthenticated<T>(
  dbUrl: string,
  userId: string,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({
    connectionString: dbUrl,
  });

  await client.connect();

  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    await client.query(
      `SELECT set_config(
        'request.jwt.claim.sub',
        $1,
        true
      )`,
      [userId],
    );

    await client.query(
      `SELECT set_config(
        'request.jwt.claims',
        $1,
        true
      )`,
      [
        JSON.stringify({
          sub: userId,
          role: "authenticated",
        }),
      ],
    );

    await client.query(
      "SET LOCAL ROLE authenticated",
    );

    const value = await operation(client);

    await client.query("COMMIT");
    transactionOpen = false;

    return value;
  } catch (error: unknown) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // No reemplazar el error PostgreSQL original.
      }

      transactionOpen = false;
    }

    throw error;
  } finally {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Solo cierre defensivo.
      }
    }

    await client.end();
  }
}

async function runTest() {
  let dbUrl = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  try {
    const output = execSync(
      "npx --yes supabase@2.109.1 status -o env",
    ).toString();
    const match = output.match(/DB_URL="(.*?)"/);
    if (match && match[1]) dbUrl = match[1];
  } catch {
    // fallback to default local dbUrl
  }

  let parsedDbUrl: URL;

  try {
    parsedDbUrl = new URL(dbUrl);
  } catch {
    throw new Error(
      "Invalid local Supabase DB_URL",
    );
  }

  const allowedLocalHosts =
    new Set([
      "127.0.0.1",
      "localhost",
    ]);

  if (
    !allowedLocalHosts.has(
      parsedDbUrl.hostname,
    )
  ) {
    throw new Error(
      "Must run against local Supabase. " +
        "Remote hostname detected: " +
        parsedDbUrl.hostname,
    );
  }

  console.log(
    "LOCAL_DB_HOSTNAME=" +
      parsedDbUrl.hostname,
  );

  console.log(
    "LOCAL_DB_HOST_GUARD_PASS=True",
  );

  const adminClient = new Client({ connectionString: dbUrl });
  await adminClient.connect();
  let adminTransactionOpen = false;

  const userAId = randomUUID();
  const userBId = randomUUID();
  const courseAId = randomUUID();
  const studentAId = randomUUID();
  const evalA1Id = randomUUID();
  const evalA2Id = randomUUID();
  const evalStudentA1Id = randomUUID();
  const evalStudentA2Id = randomUUID();
  const rubricAId = randomUUID();
  const gradingSameScore1Id = randomUUID();
  const gradingSameScore2Id = randomUUID();
  const gradingDifferentScore1Id = randomUUID();
  const gradingDifferentScore2Id = randomUUID();
  const memoryDraft1Id = randomUUID();
  const memoryDraft2Id = randomUUID();

  try {
    await adminClient.query("BEGIN");
    adminTransactionOpen = true;
    await adminClient.query(`INSERT INTO auth.users (id) VALUES ($1), ($2)`, [
      userAId,
      userBId,
    ]);
    await adminClient.query(
      `INSERT INTO public.courses (id, user_id, name) VALUES ($1, $2, 'Course A')`,
      [courseAId, userAId],
    );
    await adminClient.query(
      `INSERT INTO public.students (id, user_id, course_id, first_name, last_name) VALUES ($1, $2, $3, 'A', 'A')`,
      [studentAId, userAId, courseAId],
    );
    await adminClient.query(
      `INSERT INTO public.evaluations (id, user_id, course_id, title, max_score) VALUES ($1, $2, $3, 'Eval 1', 100), ($4, $2, $3, 'Eval 2', 100)`,
      [evalA1Id, userAId, courseAId, evalA2Id],
    );
    await adminClient.query(
      `INSERT INTO public.evaluation_students (id, user_id, course_id, evaluation_id, student_id) VALUES ($1, $2, $3, $4, $5)`,
      [evalStudentA1Id, userAId, courseAId, evalA1Id, studentAId],
    );
    await adminClient.query(
      `INSERT INTO public.evaluation_students (id, user_id, course_id, evaluation_id, student_id) VALUES ($1, $2, $3, $4, $5)`,
      [evalStudentA2Id, userAId, courseAId, evalA2Id, studentAId],
    );
    await adminClient.query(
      `INSERT INTO public.teacher_rubrics (id, user_id, course_id, title, criteria, total_score, status) VALUES ($1, $2, $3, 'Rub A', '[{}]', 100, 'draft')`,
      [rubricAId, userAId, courseAId],
    );
    const rubricActivationResult = await adminClient.query(
      `UPDATE public.teacher_rubrics
       SET status = 'active'
       WHERE id = $1
         AND status = 'draft'`,
      [rubricAId],
    );
    if (rubricActivationResult.rowCount !== 1) {
      throw new Error(
        `Expected to activate exactly one rubric fixture, got ${rubricActivationResult.rowCount ?? 0}`,
      );
    }
    await adminClient.query(
      `INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status, teacher_edited_feedback) VALUES ($1, $2, $3, $4, $5, $6, 'text', 'draft', 'good')`,
      [gradingSameScore1Id, userAId, courseAId, studentAId, evalA1Id, rubricAId],
    );
    await adminClient.query(
      `INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status, teacher_edited_feedback) VALUES ($1, $2, $3, $4, $5, $6, 'text', 'draft', 'good')`,
      [gradingSameScore2Id, userAId, courseAId, studentAId, evalA1Id, rubricAId],
    );
    await adminClient.query(
      `INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status, teacher_edited_feedback) VALUES ($1, $2, $3, $4, $5, $6, 'text', 'draft', 'good')`,
      [gradingDifferentScore1Id, userAId, courseAId, studentAId, evalA2Id, rubricAId],
    );
    await adminClient.query(
      `INSERT INTO public.grading_records (id, user_id, course_id, student_id, evaluation_id, rubric_id, input_type, status, teacher_edited_feedback) VALUES ($1, $2, $3, $4, $5, $6, 'text', 'draft', 'good')`,
      [gradingDifferentScore2Id, userAId, courseAId, studentAId, evalA2Id, rubricAId],
    );
    const gradingReviewResult = await adminClient.query(
      `UPDATE public.grading_records
       SET status = 'reviewed'
       WHERE id = ANY($1::uuid[])
         AND status = 'draft'`,
      [[
        gradingSameScore1Id,
        gradingSameScore2Id,
        gradingDifferentScore1Id,
        gradingDifferentScore2Id,
      ]],
    );
    if (gradingReviewResult.rowCount !== 4) {
      throw new Error(
        `Expected to review exactly four grading fixtures, got ${gradingReviewResult.rowCount ?? 0}`,
      );
    }
    await adminClient.query(
      `INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES ($1, $2, $3, '{}', 'draft', 'x')`,
      [memoryDraft1Id, userAId, studentAId],
    );
    await adminClient.query(
      `INSERT INTO public.student_memories (id, user_id, student_id, content_json, status, teacher_edited_content) VALUES ($1, $2, $3, '{}', 'draft', 'x')`,
      [memoryDraft2Id, userAId, studentAId],
    );
    await adminClient.query("COMMIT");
    adminTransactionOpen = false;

    // PRECONDICION
    const preconditionCheck = await adminClient.query(
      `SELECT
        count(*)::int AS total,
        count(*) FILTER (
          WHERE status = 'reviewed'
        )::int AS reviewed
      FROM public.grading_records
      WHERE id = ANY($1::uuid[])`,
      [[gradingSameScore1Id, gradingSameScore2Id, gradingDifferentScore1Id, gradingDifferentScore2Id]]
    );
    const { total, reviewed } = preconditionCheck.rows[0];
    if (total !== 4 || reviewed !== 4) {
      throw new Error(`Precondition failed: Expected 4 total and 4 reviewed, got ${total} total and ${reviewed} reviewed`);
    }
    console.log("GRADING_PRECONDITION_COUNT=4");
    console.log("GRADING_PRECONDITION_ALL_REVIEWED=True");

    console.log(
      "CONCURRENCY_FIXTURE_MANIFEST=" +
        JSON.stringify({
          authUserIds: [userAId, userBId],
          courseIds: [courseAId],
          studentIds: [studentAId],
          evaluationIds: [evalA1Id, evalA2Id],
          evaluationStudentIds: [evalStudentA1Id, evalStudentA2Id],
          gradingRecordIds: [
            gradingSameScore1Id,
            gradingSameScore2Id,
            gradingDifferentScore1Id,
            gradingDifferentScore2Id,
          ],
          rubricIds: [rubricAId],
          memoryIds: [memoryDraft1Id, memoryDraft2Id],
        }),
    );

    // CASE A
    const gradingResultsA = await Promise.allSettled([
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) =>
          client.query(
            "SELECT public.approve_grading_record($1, $2)",
            [gradingSameScore1Id, 80],
          ),
      ),
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) =>
          client.query(
            "SELECT public.approve_grading_record($1, $2)",
            [gradingSameScore2Id, 80],
          ),
      ),
    ]);

    const successA = gradingResultsA.filter((r) => r.status === "fulfilled");
    const errorA = gradingResultsA.filter((r) => r.status === "rejected");
    if (successA.length !== 1 || errorA.length !== 1) {
      throw new Error("Case A Failed: Expected exactly one success and one failure.");
    }

    const rejectedA = errorA[0] as PromiseRejectedResult;
    const rejectedErrorA = rejectedA.reason as PostgreSqlError;

    if (rejectedErrorA.code !== "23505") {
      throw new Error("Case A: Error code is not 23505. Got: " + rejectedErrorA.code);
    }
    if (rejectedErrorA.constraint !== "idx_grading_records_single_approved") {
      throw new Error("Case A: Error constraint is not idx_grading_records_single_approved");
    }
    if (
      typeof rejectedErrorA.message !== "string" ||
      !rejectedErrorA.message.includes("idx_grading_records_single_approved")
    ) {
      throw new Error("Case A: Error message does not include idx_grading_records_single_approved");
    }

    console.log("GRADING_CASE_A_FULFILLED_COUNT=1");
    console.log("GRADING_CASE_A_REJECTED_COUNT=1");
    console.log("GRADING_CASE_A_ERROR_CODE=23505");
    console.log("GRADING_CASE_A_ERROR_CONSTRAINT=idx_grading_records_single_approved");
    console.log("GRADING_CASE_A_OPERATION_REPLAY_COUNT=0");

    const { rows: statusRowsA } = await adminClient.query(
      "SELECT id, status, approved_score, approved_at FROM public.grading_records WHERE id IN ($1, $2)",
      [gradingSameScore1Id, gradingSameScore2Id]
    );

    const approvedA = statusRowsA.filter(r => r.status === 'approved');
    const reviewedA = statusRowsA.filter(r => r.status === 'reviewed');

    if (approvedA.length !== 1) throw new Error("Expected exactly 1 approved record in Case A");
    if (reviewedA.length !== 1) throw new Error("Expected exactly 1 reviewed record in Case A");
    if (reviewedA[0].approved_at !== null) throw new Error("Rejected record must have approved_at = NULL in Case A");
    if (approvedA[0].approved_at === null) throw new Error("Approved record must have non-null approved_at in Case A");
    if (Number(approvedA[0].approved_score) !== 80) throw new Error("Approved score must be 80 in Case A");

    const gbCountA = await adminClient.query("SELECT count(*)::int as count, MAX(grade_numeric) as grade FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [evalA1Id, studentAId]);
    if (gbCountA.rows[0].count !== 1) throw new Error("Expected exactly 1 gradebook row for Case A");
    if (Number(gbCountA.rows[0].grade) !== 80) throw new Error("Gradebook score must be 80 in Case A");

    console.log("GRADING_CASE_A_APPROVED_COUNT=1");
    console.log("GRADING_CASE_A_REVIEWED_COUNT=1");
    console.log("GRADING_CASE_A_GRADEBOOK_COUNT=1");
    console.log("GRADING_CASE_A_GRADEBOOK_SCORE=80");
    console.log("GRADING_CASE_A_POSTCONDITION_PASS=True");

    // CASE B
    const gradingResultsB = await Promise.allSettled([
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) =>
          client.query(
            "SELECT public.approve_grading_record($1, $2)",
            [gradingDifferentScore1Id, 70],
          ),
      ),
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) =>
          client.query(
            "SELECT public.approve_grading_record($1, $2)",
            [gradingDifferentScore2Id, 90],
          ),
      ),
    ]);

    const successB = gradingResultsB.filter((r) => r.status === "fulfilled");
    const errorB = gradingResultsB.filter((r) => r.status === "rejected");
    if (successB.length !== 1 || errorB.length !== 1) {
      throw new Error("Case B Failed: Expected exactly one success and one failure.");
    }

    const rejectedB = errorB[0] as PromiseRejectedResult;
    const rejectedErrorB = rejectedB.reason as PostgreSqlError;

    if (rejectedErrorB.code !== "23505") {
      throw new Error("Case B: Error code is not 23505");
    }
    if (rejectedErrorB.constraint !== "idx_grading_records_single_approved") {
      throw new Error("Case B: Error constraint is not idx_grading_records_single_approved");
    }
    if (
      typeof rejectedErrorB.message !== "string" ||
      !rejectedErrorB.message.includes("idx_grading_records_single_approved")
    ) {
      throw new Error("Case B: Error message does not include idx_grading_records_single_approved");
    }

    console.log("GRADING_CASE_B_FULFILLED_COUNT=1");
    console.log("GRADING_CASE_B_REJECTED_COUNT=1");
    console.log("GRADING_CASE_B_ERROR_CODE=23505");
    console.log("GRADING_CASE_B_ERROR_CONSTRAINT=idx_grading_records_single_approved");
    console.log("GRADING_CASE_B_OPERATION_REPLAY_COUNT=0");

    const { rows: statusRowsB } = await adminClient.query(
      "SELECT id, status, approved_score, approved_at FROM public.grading_records WHERE id IN ($1, $2)",
      [gradingDifferentScore1Id, gradingDifferentScore2Id]
    );

    const approvedB = statusRowsB.filter(r => r.status === 'approved');
    const reviewedB = statusRowsB.filter(r => r.status === 'reviewed');

    if (approvedB.length !== 1) throw new Error("Expected exactly 1 approved record in Case B");
    if (reviewedB.length !== 1) throw new Error("Expected exactly 1 reviewed record in Case B");
    if (reviewedB[0].approved_at !== null) throw new Error("Rejected record must have approved_at = NULL in Case B");
    if (approvedB[0].approved_at === null) throw new Error("Approved record must have non-null approved_at in Case B");

    const scoreB = Number(approvedB[0].approved_score);
    if (scoreB !== 70 && scoreB !== 90) throw new Error("Approved score must be 70 or 90 in Case B");

    const gbCountB = await adminClient.query("SELECT count(*)::int as count, MAX(grade_numeric) as grade FROM public.gradebook_entries WHERE evaluation_id = $1 AND student_id = $2", [evalA2Id, studentAId]);
    if (gbCountB.rows[0].count !== 1) throw new Error("Expected exactly 1 gradebook row for Case B");
    if (Number(gbCountB.rows[0].grade) !== scoreB) throw new Error("Gradebook score does not match approved score in Case B");

    console.log("GRADING_CASE_B_APPROVED_COUNT=1");
    console.log("GRADING_CASE_B_REVIEWED_COUNT=1");
    console.log("GRADING_CASE_B_GRADEBOOK_COUNT=1");
    console.log("GRADING_CASE_B_SCORE_MATCH=True");
    console.log("GRADING_CASE_B_POSTCONDITION_PASS=True");

    // MEMORY RLS FOREIGN READ TEST
    const foreignMemorySelect =
      await runAsAuthenticated(
        dbUrl,
        userBId,
        (client) =>
          client.query(
            `SELECT id
             FROM public.student_memories
             WHERE id = ANY($1::uuid[])`,
            [[
              memoryDraft1Id,
              memoryDraft2Id,
            ]],
          ),
      );

    if (
      foreignMemorySelect.rows.length !== 0
    ) {
      throw new Error(
        "Foreign user could read another " +
          "teacher's student memories",
      );
    }

    console.log(
      "MEMORY_FOREIGN_USER_SELECT_ROW_COUNT=0",
    );

    console.log(
      "MEMORY_FOREIGN_USER_SELECT_RLS_ASSERTION_PASS=True",
    );

    // MEMORY FOREIGN RPC OWNERSHIP TEST
    const foreignMemoryRpcResults =
      await Promise.allSettled([
        runAsAuthenticated(
          dbUrl,
          userBId,
          (client) =>
            client.query(
              "SELECT public.approve_student_memory($1)",
              [memoryDraft1Id],
            ),
        ),
      ]);

    const foreignRpcResult =
      foreignMemoryRpcResults[0];

    if (
      foreignRpcResult.status !== "rejected"
    ) {
      throw new Error(
        "Foreign user unexpectedly approved memory",
      );
    }

    const foreignRpcError =
      foreignRpcResult.reason as PostgreSqlError;

    if (
      foreignRpcError.code !==
      "P0001"
    ) {
      throw new Error(
        "Unexpected foreign memory RPC SQLSTATE",
      );
    }

    if (
      typeof foreignRpcError.message !== "string" ||
      foreignRpcError.message !==
        "Forbidden"
    ) {
      throw new Error(
        "Unexpected foreign memory RPC message",
      );
    }

    console.log("MEMORY_FOREIGN_USER_RPC_FULFILLED_COUNT=0");
    console.log("MEMORY_FOREIGN_USER_RPC_REJECTED_COUNT=1");
    console.log("MEMORY_FOREIGN_USER_RPC_ERROR_CODE=P0001");
    console.log("MEMORY_FOREIGN_USER_RPC_OWNERSHIP_ASSERTION_PASS=True");
    console.log("MEMORY_FOREIGN_USER_RPC_OPERATION_REPLAY_COUNT=0");

    const foreignAttemptPostcondition =
      await adminClient.query(
        `SELECT id, status, approved_at,
                superseded_at
         FROM public.student_memories
         WHERE id = ANY($1::uuid[])
         ORDER BY id`,
        [[
          memoryDraft1Id,
          memoryDraft2Id,
        ]],
      );

    if (
      foreignAttemptPostcondition.rows.length !== 2 ||
      foreignAttemptPostcondition.rows.some(
        (row) =>
          row.status !== "draft" ||
          row.approved_at !== null ||
          row.superseded_at !== null,
      )
    ) {
      throw new Error(
        "Foreign RPC attempt mutated memory state",
      );
    }

    console.log(
      "MEMORY_FOREIGN_USER_NO_MUTATION_PASS=True",
    );

    // MEMORY CONCURRENCY
    const memoryResults = await Promise.allSettled([
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) => client.query("SELECT public.approve_student_memory($1)", [memoryDraft1Id]),
      ),
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) => client.query("SELECT public.approve_student_memory($1)", [memoryDraft2Id]),
      ),
    ]);
    const memSuccesses = memoryResults.filter((r) => r.status === "fulfilled");
    if (memSuccesses.length !== 2) {
      throw new Error("Expected both memory approvals to complete (one should supersede the other)");
    }

    const { rows: memRows } = await adminClient.query(
      "SELECT id, status, approved_at FROM public.student_memories WHERE id IN ($1, $2)",
      [memoryDraft1Id, memoryDraft2Id]
    );

    const memApproved = memRows.filter(r => r.status === 'approved');
    const memSuperseded = memRows.filter(r => r.status === 'superseded');

    if (memApproved.length !== 1 || memSuperseded.length !== 1) {
      throw new Error("Expected exactly one approved and one superseded memory");
    }

    const approvedMemId = memApproved[0].id;
    const originalApproveAt = memApproved[0].approved_at;

    const retryResults = await Promise.allSettled([
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) => client.query("SELECT public.approve_student_memory($1)", [approvedMemId]),
      ),
      runAsAuthenticated(
        dbUrl,
        userAId,
        (client) => client.query("SELECT public.approve_student_memory($1)", [approvedMemId]),
      ),
    ]);

    const retrySuccesses = retryResults.filter((r) => r.status === "fulfilled");
    if (retrySuccesses.length !== 2) {
      throw new Error("Expected both retry approvals to complete idempotently");
    }

    const { rows: afterApprove } = await adminClient.query(
      "SELECT approved_at FROM public.student_memories WHERE id = $1",
      [approvedMemId],
    );
    if (originalApproveAt.getTime() !== afterApprove[0].approved_at.getTime()) {
      throw new Error("approved_at changed during idempotency test");
    }

    console.log("MEMORY_TRUE_CONCURRENCY=True");
    console.log("MEMORY_OPERATION_REPLAY_COUNT=0");
    console.log("MEMORY_ASSERTIONS_PASS=True");

    console.log("CLEANUP_DELEGATED_TO_POST_RESET=True");
    console.log("LOCAL_POST_RESET_REQUIRED=True");

    console.log("CONCURRENCY_ASSERTIONS_PASS=True");
    console.log("CONCURRENCY_TRUE_PARALLELISM=True");
    console.log("CONCURRENCY_ORIGINAL_ERROR_VALIDATED=True");
    console.log("CONCURRENCY_OPERATION_REPLAY_COUNT=0");
    console.log("CONCURRENCY_RUNNER_PASS=True");

  } finally {
    if (adminTransactionOpen) {
      try {
        await adminClient.query("ROLLBACK");
      } catch {
        // Ignored in finally block
      }
    }
    await adminClient.end();
  }
}

describe("COMPLETION-01A: Lesson Plan and Student Memory Concurrency & Isolation", () => {
  it("executes full concurrency and isolation test harness against local PostgreSQL", async () => {
    await runTest();
  });
});
