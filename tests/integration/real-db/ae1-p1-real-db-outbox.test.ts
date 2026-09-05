/**
 * PROFE A+ — AE1-P1 Real Database Outbox & Atomicity Suite
 * Verifies transactional atomicity, idempotency, envelope contracts, and
 * exactly-once emission of assessment.graded in real PostgreSQL.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Client } from 'pg';

const DB_URL =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('AE1-P1: Real DB Outbox & Atomic Grading Approval', () => {
  let client: Client;
  const testTeacherId = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const foreignTeacherId = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';

  async function cleanup() {
    await client.query(`
      ALTER TABLE public.grading_records DISABLE TRIGGER USER;
      DELETE FROM public.automation_events WHERE teacher_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.gradebook_entries WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.grading_records WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.assessment_submissions WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.evaluation_students WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.evaluations WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.students WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      DELETE FROM public.courses WHERE user_id IN ('${testTeacherId}', '${foreignTeacherId}');
      ALTER TABLE public.grading_records ENABLE TRIGGER USER;
    `);
  }

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    // Ensure test users exist in auth.users
    await client.query(`
      INSERT INTO auth.users (id, email)
      VALUES 
        ('${testTeacherId}', 'teacher-a@profea.cl'),
        ('${foreignTeacherId}', 'teacher-b@profea.cl')
      ON CONFLICT (id) DO NOTHING;
    `);

    await cleanup();
  });

  beforeEach(async () => {
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await client.end();
  });

  it('proves initial successful grading approval atomically creates exactly one assessment.graded outbox event', async () => {
    // 1. Create course, student, evaluation, evaluation_student, and grading_record
    const courseRes = await client.query(`
      INSERT INTO public.courses (user_id, name, level)
      VALUES ('${testTeacherId}', 'Matemáticas 1A', '1 Medio')
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    const studentRes = await client.query(`
      INSERT INTO public.students (user_id, course_id, first_name, last_name)
      VALUES ('${testTeacherId}', '${courseId}', 'Juan', 'Pérez')
      RETURNING id;
    `);
    const studentId = studentRes.rows[0].id;

    const evalRes = await client.query(`
      INSERT INTO public.evaluations (user_id, course_id, title, max_score, status)
      VALUES ('${testTeacherId}', '${courseId}', 'Prueba 1 Álgebra', 40, 'grading')
      RETURNING id;
    `);
    const evalId = evalRes.rows[0].id;

    const evalStudentRes = await client.query(`
      INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id, grading_status)
      VALUES ('${testTeacherId}', '${courseId}', '${evalId}', '${studentId}', 'needs_teacher_approval')
      RETURNING id;
    `);
    const evalStudentId = evalStudentRes.rows[0].id;

    const subRes = await client.query(`
      INSERT INTO public.assessment_submissions (user_id, evaluation_id, evaluation_student_id, course_id, student_id, grade_numeric, submission_status)
      VALUES ('${testTeacherId}', '${evalId}', '${evalStudentId}', '${courseId}', '${studentId}', 20, 'submitted')
      RETURNING id;
    `);
    const submissionId = subRes.rows[0].id;

    const gradingRes = await client.query(`
      INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, status, suggested_score, input_type, teacher_edited_feedback)
      VALUES ('${testTeacherId}', '${courseId}', '${studentId}', '${evalId}', '${submissionId}', 'draft', 20, 'rubric', 'Excelente desempeño.')
      RETURNING id;
    `);
    const gradingRecordId = gradingRes.rows[0].id;

    await client.query(`
      UPDATE public.grading_records
      SET status = 'reviewed'
      WHERE id = '${gradingRecordId}';
    `);

    // 2. Execute atomic approve_and_sync_grading as authenticated user testTeacherId
    await client.query('BEGIN');
    await client.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
    await client.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);

    const approveRes = await client.query(`
      SELECT public.approve_and_sync_grading('${gradingRecordId}'::uuid, 24::numeric) as result;
    `);
    await client.query('COMMIT');

    const resJson = approveRes.rows[0].result;
    expect(resJson.status).toBe('approved');
    expect(resJson.grade_numeric).toBe(24);

    // 3. Verify exactly one outbox event was created in public.automation_events
    const eventsRes = await client.query(`
      SELECT * FROM public.automation_events
      WHERE aggregate_id = '${gradingRecordId}';
    `);

    expect(eventsRes.rows).toHaveLength(1);
    const event = eventsRes.rows[0];

    // Envelope contract assertions
    expect(event.event_type).toBe('assessment.graded');
    expect(event.event_version).toBe('1.0.0');
    expect(event.schema_version).toBe('1.0.0');
    expect(event.status).toBe('PENDING');
    expect(event.teacher_id).toBe(testTeacherId);
    expect(event.producer).toBe('evaluations.grading_service');
    expect(event.actor.id).toBe(testTeacherId);
    expect(event.correlation_id).toBe(gradingRecordId);
    expect(event.automation_depth).toBe(0);

    // Minimal facts assertions
    expect(event.minimal_facts.score_percentage).toBe(60.0); // 24 / 40 * 100 = 60.0%
    expect(event.minimal_facts.score).toBe(24);
    expect(event.minimal_facts.approved_score).toBe(24);
    expect(event.minimal_facts.max_score).toBe(40);
    expect(event.minimal_facts.status).toBe('approved');

    // Reference IDs assertions
    expect(event.reference_ids.grading_record_id).toBe(gradingRecordId);
    expect(event.reference_ids.course_id).toBe(courseId);
    expect(event.reference_ids.student_id).toBe(studentId);
    expect(event.reference_ids.evaluation_id).toBe(evalId);

    // 4. Safe retry of already-approved grading emits ZERO additional events
    await client.query('BEGIN');
    await client.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
    await client.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);

    const retryRes = await client.query(`
      SELECT public.approve_and_sync_grading('${gradingRecordId}'::uuid, 24::numeric) as result;
    `);
    await client.query('COMMIT');
    expect(retryRes.rows[0].result.status).toBe('approved');

    const eventsAfterRetry = await client.query(`
      SELECT count(*) FROM public.automation_events
      WHERE aggregate_id = '${gradingRecordId}';
    `);
    expect(parseInt(eventsAfterRetry.rows[0].count, 10)).toBe(1);
  });

  it('foreign-tenant grading attempt is rejected and emits zero events', async () => {
    // 1. Create grading record owned by foreignTeacherId
    const courseRes = await client.query(`
      INSERT INTO public.courses (user_id, name, level)
      VALUES ('${foreignTeacherId}', 'Historia 1B', '1 Medio')
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    const studentRes = await client.query(`
      INSERT INTO public.students (user_id, course_id, first_name, last_name)
      VALUES ('${foreignTeacherId}', '${courseId}', 'Pedro', 'Gómez')
      RETURNING id;
    `);
    const studentId = studentRes.rows[0].id;

    const evalRes = await client.query(`
      INSERT INTO public.evaluations (user_id, course_id, title, max_score, status)
      VALUES ('${foreignTeacherId}', '${courseId}', 'Control Historia', 50, 'grading')
      RETURNING id;
    `);
    const evalId = evalRes.rows[0].id;

    const evalStudentRes = await client.query(`
      INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id, grading_status)
      VALUES ('${foreignTeacherId}', '${courseId}', '${evalId}', '${studentId}', 'needs_teacher_approval')
      RETURNING id;
    `);
    const evalStudentId = evalStudentRes.rows[0].id;

    const subRes = await client.query(`
      INSERT INTO public.assessment_submissions (user_id, evaluation_id, evaluation_student_id, course_id, student_id, grade_numeric, submission_status)
      VALUES ('${foreignTeacherId}', '${evalId}', '${evalStudentId}', '${courseId}', '${studentId}', 30, 'submitted')
      RETURNING id;
    `);
    const submissionId = subRes.rows[0].id;

    const gradingRes = await client.query(`
      INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, status, suggested_score, input_type, teacher_edited_feedback)
      VALUES ('${foreignTeacherId}', '${courseId}', '${studentId}', '${evalId}', '${submissionId}', 'draft', 30, 'rubric', 'Buen trabajo.')
      RETURNING id;
    `);
    const foreignGradingId = gradingRes.rows[0].id;

    await client.query(`
      UPDATE public.grading_records
      SET status = 'reviewed'
      WHERE id = '${foreignGradingId}';
    `);

    // 2. Attempt to approve as testTeacherId -> must be rejected with 'Forbidden'
    let threw = false;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
      await client.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);

      await client.query(`
        SELECT public.approve_and_sync_grading('${foreignGradingId}'::uuid, 35::numeric);
      `);
      await client.query('COMMIT');
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      threw = true;
      const error = err as Error;
      expect(error.message).toContain('Forbidden');
    }
    expect(threw).toBe(true);

    // 3. Verify zero outbox events were inserted
    const events = await client.query(`
      SELECT count(*) FROM public.automation_events
      WHERE aggregate_id = '${foreignGradingId}';
    `);
    expect(parseInt(events.rows[0].count, 10)).toBe(0);
  });

  it('failed grading validation emits zero events and rolls back transaction', async () => {
    // 1. Create course, student, evaluation (max_score 40), and grading_record
    const courseRes = await client.query(`
      INSERT INTO public.courses (user_id, name, level)
      VALUES ('${testTeacherId}', 'Física 1C', '1 Medio')
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    const studentRes = await client.query(`
      INSERT INTO public.students (user_id, course_id, first_name, last_name)
      VALUES ('${testTeacherId}', '${courseId}', 'Ana', 'Silva')
      RETURNING id;
    `);
    const studentId = studentRes.rows[0].id;

    const evalRes = await client.query(`
      INSERT INTO public.evaluations (user_id, course_id, title, max_score, status)
      VALUES ('${testTeacherId}', '${courseId}', 'Prueba Física', 40, 'grading')
      RETURNING id;
    `);
    const evalId = evalRes.rows[0].id;

    const evalStudentRes = await client.query(`
      INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id, grading_status)
      VALUES ('${testTeacherId}', '${courseId}', '${evalId}', '${studentId}', 'needs_teacher_approval')
      RETURNING id;
    `);
    const evalStudentId = evalStudentRes.rows[0].id;

    const subRes = await client.query(`
      INSERT INTO public.assessment_submissions (user_id, evaluation_id, evaluation_student_id, course_id, student_id, grade_numeric, submission_status)
      VALUES ('${testTeacherId}', '${evalId}', '${evalStudentId}', '${courseId}', '${studentId}', 20, 'submitted')
      RETURNING id;
    `);
    const submissionId = subRes.rows[0].id;

    const gradingRes = await client.query(`
      INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, status, suggested_score, input_type, teacher_edited_feedback)
      VALUES ('${testTeacherId}', '${courseId}', '${studentId}', '${evalId}', '${submissionId}', 'draft', 20, 'rubric', 'Feedback test')
      RETURNING id;
    `);
    const gradingRecordId = gradingRes.rows[0].id;

    await client.query(`
      UPDATE public.grading_records
      SET status = 'reviewed'
      WHERE id = '${gradingRecordId}';
    `);

    // 2. Attempt to approve with score > max_score (99 > 40)
    let threw = false;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
      await client.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);

      await client.query(`
        SELECT public.approve_and_sync_grading('${gradingRecordId}'::uuid, 99::numeric);
      `);
      await client.query('COMMIT');
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      threw = true;
      const error = err as Error;
      expect(error.message).toContain('Score exceeds evaluation max_score');
    }
    expect(threw).toBe(true);

    // 3. Verify zero outbox events were inserted
    const events = await client.query(`
      SELECT count(*) FROM public.automation_events
      WHERE aggregate_id = '${gradingRecordId}';
    `);
    expect(parseInt(events.rows[0].count, 10)).toBe(0);

    // 4. Verify grading record status remained 'reviewed'
    const recordRes = await client.query(`
      SELECT status FROM public.grading_records WHERE id = '${gradingRecordId}';
    `);
    expect(recordRes.rows[0].status).toBe('reviewed');
  });

  it('proves true physically concurrent approvals across independent DB sessions serialize safely to exactly one event', async () => {
    // 1. Setup fixtures for concurrency test
    const courseRes = await client.query(`
      INSERT INTO public.courses (user_id, name, level)
      VALUES ('${testTeacherId}', 'Biología 1D', '1 Medio')
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    const studentRes = await client.query(`
      INSERT INTO public.students (user_id, course_id, first_name, last_name)
      VALUES ('${testTeacherId}', '${courseId}', 'Camila', 'Vargas')
      RETURNING id;
    `);
    const studentId = studentRes.rows[0].id;

    const evalRes = await client.query(`
      INSERT INTO public.evaluations (user_id, course_id, title, max_score, status)
      VALUES ('${testTeacherId}', '${courseId}', 'Control Célula', 40, 'grading')
      RETURNING id;
    `);
    const evalId = evalRes.rows[0].id;

    const evalStudentRes = await client.query(`
      INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id, grading_status)
      VALUES ('${testTeacherId}', '${courseId}', '${evalId}', '${studentId}', 'needs_teacher_approval')
      RETURNING id;
    `);
    const evalStudentId = evalStudentRes.rows[0].id;

    const subRes = await client.query(`
      INSERT INTO public.assessment_submissions (user_id, evaluation_id, evaluation_student_id, course_id, student_id, grade_numeric, submission_status)
      VALUES ('${testTeacherId}', '${evalId}', '${evalStudentId}', '${courseId}', '${studentId}', 25, 'submitted')
      RETURNING id;
    `);
    const submissionId = subRes.rows[0].id;

    const gradingRes = await client.query(`
      INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, status, suggested_score, input_type, teacher_edited_feedback)
      VALUES ('${testTeacherId}', '${courseId}', '${studentId}', '${evalId}', '${submissionId}', 'draft', 25, 'rubric', 'Muy buen análisis celular.')
      RETURNING id;
    `);
    const gradingRecordId = gradingRes.rows[0].id;

    await client.query(`
      UPDATE public.grading_records
      SET status = 'reviewed'
      WHERE id = '${gradingRecordId}';
    `);

    // 2. Open TWO independent PostgreSQL client sessions
    const clientA = new Client({ connectionString: DB_URL });
    const clientB = new Client({ connectionString: DB_URL });
    await clientA.connect();
    await clientB.connect();

    try {
      const executeApproval = async (sessionClient: Client, score: number) => {
        try {
          await sessionClient.query('BEGIN');
          await sessionClient.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
          await sessionClient.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);
          const res = await sessionClient.query(`
            SELECT public.approve_and_sync_grading('${gradingRecordId}'::uuid, ${score}::numeric) as result;
          `);
          await sessionClient.query('COMMIT');
          return { ok: true, result: res.rows[0].result };
        } catch (err: unknown) {
          await sessionClient.query('ROLLBACK').catch(() => null);
          return { ok: false, error: (err as Error).message };
        }
      };

      // 3. Execute genuinely overlapping concurrent calls via Promise.all
      const results = await Promise.all([
        executeApproval(clientA, 28),
        executeApproval(clientB, 28),
      ]);

      // Both concurrent executions must succeed or serialize safely without error
      expect(results[0].ok).toBe(true);
      expect(results[1].ok).toBe(true);

      // 4. Verify physical database consistency
      // Exactly 1 outbox event emitted
      const eventsRes = await client.query(`
        SELECT * FROM public.automation_events
        WHERE aggregate_id = '${gradingRecordId}';
      `);
      expect(eventsRes.rows).toHaveLength(1);
      expect(eventsRes.rows[0].event_type).toBe('assessment.graded');
      expect(eventsRes.rows[0].status).toBe('PENDING');

      // Grading record is approved
      const recordRes = await client.query(`
        SELECT status, approved_score FROM public.grading_records WHERE id = '${gradingRecordId}';
      `);
      expect(recordRes.rows[0].status).toBe('approved');
      expect(parseFloat(recordRes.rows[0].approved_score)).toBe(28);

      // Exactly 1 assessment submission
      const subCheck = await client.query(`
        SELECT count(*) FROM public.assessment_submissions
        WHERE evaluation_id = '${evalId}' AND student_id = '${studentId}';
      `);
      expect(parseInt(subCheck.rows[0].count, 10)).toBe(1);

      // Evaluation student is graded
      const evalStudentCheck = await client.query(`
        SELECT grading_status FROM public.evaluation_students WHERE id = '${evalStudentId}';
      `);
      expect(evalStudentCheck.rows[0].grading_status).toBe('graded');

      // Exactly 1 gradebook entry
      const gbCheck = await client.query(`
        SELECT count(*), status, grade_numeric FROM public.gradebook_entries
        WHERE evaluation_id = '${evalId}' AND student_id = '${studentId}'
        GROUP BY status, grade_numeric;
      `);
      expect(parseInt(gbCheck.rows[0].count, 10)).toBe(1);
      expect(gbCheck.rows[0].status).toBe('published');
      expect(parseFloat(gbCheck.rows[0].grade_numeric)).toBe(28);

      // Verify automation_events does NOT contain logical_event_key column
      const colRes = await client.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'automation_events' AND column_name = 'logical_event_key';
      `);
      expect(colRes.rows).toHaveLength(0);
    } finally {
      await clientA.end();
      await clientB.end();
    }
  });

  it('proves forced failure on outbox event INSERT atomically rolls back all grading writes', async () => {
    // 1. Create fixtures for atomic rollback test
    const courseRes = await client.query(`
      INSERT INTO public.courses (user_id, name, level)
      VALUES ('${testTeacherId}', 'Química 1E', '1 Medio')
      RETURNING id;
    `);
    const courseId = courseRes.rows[0].id;

    const studentRes = await client.query(`
      INSERT INTO public.students (user_id, course_id, first_name, last_name)
      VALUES ('${testTeacherId}', '${courseId}', 'Diego', 'Rojas')
      RETURNING id;
    `);
    const studentId = studentRes.rows[0].id;

    const evalRes = await client.query(`
      INSERT INTO public.evaluations (user_id, course_id, title, max_score, status)
      VALUES ('${testTeacherId}', '${courseId}', 'Laboratorio Reacciones', 40, 'grading')
      RETURNING id;
    `);
    const evalId = evalRes.rows[0].id;

    const evalStudentRes = await client.query(`
      INSERT INTO public.evaluation_students (user_id, course_id, evaluation_id, student_id, grading_status)
      VALUES ('${testTeacherId}', '${courseId}', '${evalId}', '${studentId}', 'needs_teacher_approval')
      RETURNING id;
    `);
    const evalStudentId = evalStudentRes.rows[0].id;

    const subRes = await client.query(`
      INSERT INTO public.assessment_submissions (user_id, evaluation_id, evaluation_student_id, course_id, student_id, grade_numeric, submission_status)
      VALUES ('${testTeacherId}', '${evalId}', '${evalStudentId}', '${courseId}', '${studentId}', 15, 'submitted')
      RETURNING id;
    `);
    const submissionId = subRes.rows[0].id;

    const gradingRes = await client.query(`
      INSERT INTO public.grading_records (user_id, course_id, student_id, evaluation_id, submission_id, status, suggested_score, input_type, teacher_edited_feedback)
      VALUES ('${testTeacherId}', '${courseId}', '${studentId}', '${evalId}', '${submissionId}', 'draft', 15, 'rubric', 'Revisar informe de laboratorio.')
      RETURNING id;
    `);
    const gradingRecordId = gradingRes.rows[0].id;

    await client.query(`
      UPDATE public.grading_records
      SET status = 'reviewed'
      WHERE id = '${gradingRecordId}';
    `);

    // Record baseline state before attempted approval
    const preGrading = await client.query(`SELECT status, approved_score FROM public.grading_records WHERE id = '${gradingRecordId}';`);
    expect(preGrading.rows[0].status).toBe('reviewed');
    expect(preGrading.rows[0].approved_score).toBeNull();

    const preEvalStudent = await client.query(`SELECT grading_status FROM public.evaluation_students WHERE id = '${evalStudentId}';`);
    expect(preEvalStudent.rows[0].grading_status).toBe('needs_teacher_approval');

    const preGradebook = await client.query(`SELECT count(*) FROM public.gradebook_entries WHERE evaluation_id = '${evalId}';`);
    expect(parseInt(preGradebook.rows[0].count, 10)).toBe(0);

    const preEvents = await client.query(`SELECT count(*) FROM public.automation_events WHERE aggregate_id = '${gradingRecordId}';`);
    expect(parseInt(preEvents.rows[0].count, 10)).toBe(0);

    // 2. Attach transient failure-injection trigger to public.automation_events
    await client.query(`
      CREATE OR REPLACE FUNCTION fail_assessment_graded_event_insert()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.event_type = 'assessment.graded' THEN
          RAISE EXCEPTION 'FORCED_OUTBOX_EVENT_INSERT_FAILURE';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_test_fail_event_insert
        BEFORE INSERT ON public.automation_events
        FOR EACH ROW EXECUTE FUNCTION fail_assessment_graded_event_insert();
    `);

    // 3. Attempt approve_and_sync_grading and observe forced exception
    let failureObserved = false;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('request.jwt.claim.sub', '${testTeacherId}', true);`);
      await client.query(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: testTeacherId, role: 'authenticated' })}', true);`);

      await client.query(`
        SELECT public.approve_and_sync_grading('${gradingRecordId}'::uuid, 30::numeric);
      `);
      await client.query('COMMIT');
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      failureObserved = true;
      const error = err as Error;
      expect(error.message).toContain('FORCED_OUTBOX_EVENT_INSERT_FAILURE');
    } finally {
      // 4. Remove transient test trigger leaving zero persistent schema delta
      await client.query(`
        DROP TRIGGER IF EXISTS trg_test_fail_event_insert ON public.automation_events;
        DROP FUNCTION IF EXISTS fail_assessment_graded_event_insert();
      `);
    }

    expect(failureObserved).toBe(true);

    // 5. Verify atomic rollback across all tables
    // Rollback Assert 1: grading_records status remains 'reviewed'
    const postGrading = await client.query(`SELECT status, approved_score FROM public.grading_records WHERE id = '${gradingRecordId}';`);
    expect(postGrading.rows[0].status).toBe('reviewed');
    expect(postGrading.rows[0].approved_score).toBeNull();

    // Rollback Assert 2: assessment_submissions grade_numeric was NOT updated to 30
    const postSub = await client.query(`SELECT grade_numeric FROM public.assessment_submissions WHERE id = '${submissionId}';`);
    expect(parseFloat(postSub.rows[0].grade_numeric)).toBe(15);

    // Rollback Assert 3: evaluation_students grading_status was NOT updated to 'graded'
    const postEvalStudent = await client.query(`SELECT grading_status FROM public.evaluation_students WHERE id = '${evalStudentId}';`);
    expect(postEvalStudent.rows[0].grading_status).toBe('needs_teacher_approval');

    // Rollback Assert 4: gradebook_entries has zero published entries committed
    const postGradebook = await client.query(`SELECT count(*) FROM public.gradebook_entries WHERE evaluation_id = '${evalId}';`);
    expect(parseInt(postGradebook.rows[0].count, 10)).toBe(0);

    // Rollback Assert 5: automation_events has zero assessment.graded events committed
    const postEvents = await client.query(`SELECT count(*) FROM public.automation_events WHERE aggregate_id = '${gradingRecordId}';`);
    expect(parseInt(postEvents.rows[0].count, 10)).toBe(0);
  });
});

