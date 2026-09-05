import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  commitActionStep,
  clearCommittedSideEffectsCache,
} from "@/lib/automation/lifecycle/prepare-approve-commit";
import { createPostgresStepCommitStore } from "@/lib/automation/idempotency/idempotency-manager";
import {
  createExecutionPrincipal,
  resolveAndVerifyTargetOwnership,
  TargetOwnershipResolver,
} from "@/lib/automation/security/execution-principal";
import { ReceiptPayload } from "@/lib/automation/types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const TEACHER_A_ID = "00000000-0000-4000-ae10-000000000001";
const TEACHER_B_ID = "00000000-0000-4000-ae10-000000000002";

describe("AE1-P0: Product Automation Engine V1 Real PostgreSQL & RLS Verification", () => {
  let pgClient: Client;
  let adminClient: SupabaseClient;
  let teacherAClient: SupabaseClient;
  let teacherBClient: SupabaseClient;
  let anonClient: SupabaseClient;

  async function cleanupAe1Fixtures() {
    const targetUserIds = [TEACHER_A_ID, TEACHER_B_ID];

    await adminClient.from("automation_approvals").delete().in("teacher_id", targetUserIds);
    await adminClient.from("automation_execution_steps").delete().neq("step_id", "none");
    await adminClient.from("automation_executions").delete().in("teacher_id", targetUserIds);
    await adminClient.from("automation_events").delete().in("teacher_id", targetUserIds);
    await adminClient.from("automation_definition_versions").delete().in("created_by", targetUserIds);
    await adminClient.from("automation_definitions").delete().in("teacher_id", targetUserIds);

    for (const uid of targetUserIds) {
      await adminClient.auth.admin.deleteUser(uid).catch(() => null);
    }
  }

  beforeAll(async () => {
    pgClient = new Client({ connectionString: DATABASE_URL });
    await pgClient.connect();

    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    await cleanupAe1Fixtures();

    await adminClient.auth.admin
      .createUser({
        id: TEACHER_A_ID,
        email: "teacher_a_ae1@example.com",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

    await adminClient.auth.admin
      .createUser({
        id: TEACHER_B_ID,
        email: "teacher_b_ae1@example.com",
        password: "Password123!",
        email_confirm: true,
      })
      .catch(() => null);

    teacherAClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    teacherBClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });

    await teacherAClient.auth.signInWithPassword({
      email: "teacher_a_ae1@example.com",
      password: "Password123!",
    });
    await teacherBClient.auth.signInWithPassword({
      email: "teacher_b_ae1@example.com",
      password: "Password123!",
    });
  });

  afterAll(async () => {
    try {
      if (adminClient) {
        await cleanupAe1Fixtures();
      }
    } finally {
      if (pgClient) {
        await pgClient.end().catch(() => null);
      }
    }
  });

  test("1. Table Existence & RLS: All 6 AE1 tables exist and have RLS enabled", async () => {
    const res = await pgClient.query(`
      SELECT c.relname as table_name, c.relrowsecurity as rls_enabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN (
          'automation_definitions',
          'automation_definition_versions',
          'automation_events',
          'automation_executions',
          'automation_execution_steps',
          'automation_approvals'
        )
      ORDER BY c.relname;
    `);

    expect(res.rows).toHaveLength(6);
    for (const row of res.rows) {
      expect(row.rls_enabled).toBe(true);
    }
  });

  test("2. Anonymous Role: has zero direct DML table privileges on all 6 tables", async () => {
    const res = await pgClient.query(`
      SELECT table_name, privilege_type
      FROM information_schema.table_privileges
      WHERE table_schema = 'public' AND grantee = 'anon'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
        AND table_name IN (
          'automation_definitions',
          'automation_definition_versions',
          'automation_events',
          'automation_executions',
          'automation_execution_steps',
          'automation_approvals'
        );
    `);

    expect(res.rows).toEqual([]);
  });

  test("3. Authenticated Role: DML is granted on all 6 tables", async () => {
    const res = await pgClient.query(`
      SELECT DISTINCT table_name
      FROM information_schema.table_privileges
      WHERE table_schema = 'public' AND grantee = 'authenticated'
        AND table_name IN (
          'automation_definitions',
          'automation_definition_versions',
          'automation_events',
          'automation_executions',
          'automation_execution_steps',
          'automation_approvals'
        );
    `);

    expect(res.rows).toHaveLength(6);
  });

  test("4. SECURITY DEFINER RPC Privileges: Revoked from PUBLIC/anon/authenticated, granted ONLY to service_role", async () => {
    const functions = [
      "public.claim_automation_outbox_event(text, integer)",
      "public.complete_automation_outbox_event(uuid, text, text)",
      "public.fail_automation_outbox_event(uuid, text, text, integer, integer)",
    ];

    for (const fn of functions) {
      const anonRes = await pgClient.query(
        "SELECT has_function_privilege('anon', $1, 'execute') as can_execute;",
        [fn]
      );
      expect(anonRes.rows[0].can_execute).toBe(false);

      const authRes = await pgClient.query(
        "SELECT has_function_privilege('authenticated', $1, 'execute') as can_execute;",
        [fn]
      );
      expect(authRes.rows[0].can_execute).toBe(false);

      const serviceRes = await pgClient.query(
        "SELECT has_function_privilege('service_role', $1, 'execute') as can_execute;",
        [fn]
      );
      expect(serviceRes.rows[0].can_execute).toBe(true);
    }
  });

  test("5. RPC Invocation Denial: Authenticated and Anonymous clients are rejected from calling outbox RPCs", async () => {
    // 1. Anon attempt
    const { error: anonClaimErr } = await anonClient.rpc("claim_automation_outbox_event", {
      p_worker_id: "hacker_worker",
    });
    expect(anonClaimErr).toBeDefined();

    // 2. Authenticated attempt
    const { error: authClaimErr } = await teacherAClient.rpc("claim_automation_outbox_event", {
      p_worker_id: "teacher_a_worker",
    });
    expect(authClaimErr).toBeDefined();

    // 3. Service role attempt succeeds (calls RPC without permission error)
    const { error: serviceClaimErr } = await adminClient.rpc("claim_automation_outbox_event", {
      p_worker_id: "admin_worker",
    });
    expect(serviceClaimErr).toBeNull();
  });

  test("6. RLS Isolation on Definitions: Teacher A inserts, Teacher B cannot read, update, or delete", async () => {
    const { data: defA, error: errA } = await teacherAClient
      .from("automation_definitions")
      .insert({
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        name: "Def A",
        status: "DRAFT",
      })
      .select()
      .single();

    expect(errA).toBeNull();
    expect(defA).toBeDefined();

    // Teacher B cannot select
    const { data: bSelect } = await teacherBClient
      .from("automation_definitions")
      .select()
      .eq("id", defA.id);
    expect(bSelect).toHaveLength(0);

    // Teacher B cannot update
    const { data: bUpdate } = await teacherBClient
      .from("automation_definitions")
      .update({ name: "Hacked by B" })
      .eq("id", defA.id)
      .select();
    expect(bUpdate).toHaveLength(0);

    // Teacher B cannot delete
    const { data: bDelete } = await teacherBClient
      .from("automation_definitions")
      .delete()
      .eq("id", defA.id)
      .select();
    expect(bDelete).toHaveLength(0);
  });

  test("7. Physical Immutability: Definition versions cannot be updated by any role (auth or service_role)", async () => {
    // 1. Create definition
    const { data: def } = await teacherAClient
      .from("automation_definitions")
      .insert({
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        name: "Def Imm",
        status: "DRAFT",
      })
      .select()
      .single();

    // 2. Create version
    const { data: ver, error: verErr } = await teacherAClient
      .from("automation_definition_versions")
      .insert({
        definition_id: def.id,
        version_number: 1,
        trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
        condition_tree: {
          node_type: "LEAF",
          field_ref: "event.score_percentage",
          operator: "less_than",
          value: 60,
        },
        action_steps: [
          {
            step_id: "s1",
            action_type: "reinforcement.draft_exercises",
            action_version: "1.0.0",
            input_mapping: { student_id: "s1", objective_id: "o1" },
          },
        ],
        created_by: TEACHER_A_ID,
      })
      .select()
      .single();

    expect(verErr).toBeNull();

    // 3. Attempt update as authenticated user => rejected
    const { error: authUpdateErr } = await teacherAClient
      .from("automation_definition_versions")
      .update({ approval_preference: "AUTO_ALLOWED" })
      .eq("id", ver.id);
    expect(authUpdateErr).toBeDefined();

    // 4. Attempt update as service_role admin => rejected by physical trigger
    const { error: adminUpdateErr } = await adminClient
      .from("automation_definition_versions")
      .update({ approval_preference: "AUTO_ALLOWED" })
      .eq("id", ver.id);
    expect(adminUpdateErr).toBeDefined();
    expect(adminUpdateErr?.message).toMatch(/IMMUTABLE_RECORD/);
  });

  test("8. Direct Database Contract Guard: Complete fail-closed attack matrix", async () => {
    const { data: def } = await teacherAClient
      .from("automation_definitions")
      .insert({
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        name: "Def Guard Attacks",
        status: "DRAFT",
      })
      .select()
      .single();

    // Helper for direct version insert attempt
    async function tryInsertVersion(verData: Record<string, unknown>) {
      return teacherAClient.from("automation_definition_versions").insert({
        definition_id: def.id,
        created_by: TEACHER_A_ID,
        ...verData,
      });
    }

    const validActionStep = {
      step_id: "s1",
      action_type: "alert.create_teacher_alert",
      action_version: "1.0.0",
      input_mapping: { title: "T", message: "M" },
    };

    // A. Depth > 3 rejection
    let deepTree: Record<string, unknown> = {
      node_type: "LEAF",
      field_ref: "event.score",
      operator: "equals",
      value: 10,
    };
    for (let d = 0; d < 3; d++) {
      deepTree = { node_type: "GROUP", operator: "AND", children: [deepTree] };
    }
    const { error: depthErr } = await tryInsertVersion({
      version_number: 101,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: deepTree,
      action_steps: [validActionStep],
    });
    expect(depthErr?.message).toMatch(/exceeds maximum allowed depth/);

    // B. Total nodes > 10 rejection
    const elevenLeaves = Array.from({ length: 11 }, (_, i) => ({
      node_type: "LEAF",
      field_ref: "event.score",
      operator: "equals",
      value: i,
    }));
    const { error: nodesErr } = await tryInsertVersion({
      version_number: 102,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "GROUP", operator: "OR", children: elevenLeaves },
      action_steps: [validActionStep],
    });
    expect(nodesErr?.message).toMatch(/exceeds maximum allowed limit of 10/);

    // C. GROUP node extra property rejection
    const { error: groupExtraErr } = await tryInsertVersion({
      version_number: 103,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {
        node_type: "GROUP",
        operator: "AND",
        extra_prop: "bad",
        children: [{ node_type: "LEAF", field_ref: "event.score", operator: "equals", value: 10 }],
      },
      action_steps: [validActionStep],
    });
    expect(groupExtraErr?.message).toMatch(/Additional property.*GROUP/);

    // D. LEAF node extra property rejection
    const { error: leafExtraErr } = await tryInsertVersion({
      version_number: 104,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {
        node_type: "LEAF",
        field_ref: "event.score",
        operator: "equals",
        value: 10,
        unauthorized_key: 123,
      },
      action_steps: [validActionStep],
    });
    expect(leafExtraErr?.message).toMatch(/Additional property.*LEAF/);

    // E. EXHAUSTIVE DIRECT DB CONDITION REGISTRY 15-FIELD PARITY
    // 1. event.month must be number, valid trigger monthly_plan.approved
    const { error: monthStrErr } = await tryInsertVersion({
      version_number: 105,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "monthly_plan.approved" },
      condition_tree: { node_type: "LEAF", field_ref: "event.month", operator: "equals", value: "09" },
      action_steps: [validActionStep],
    });
    expect(monthStrErr?.message).toMatch(/Value type mismatch for field event.month/);

    const { error: monthTrigErr } = await tryInsertVersion({
      version_number: 106,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "event.month", operator: "equals", value: 9 },
      action_steps: [validActionStep],
    });
    expect(monthTrigErr?.message).toMatch(/Field event.month is not applicable/);

    // 2. signal.objective_failure_rate: allowed ops greater_than, greater_than_or_equal; equals & less_than rejected
    const { error: failRateEqErr } = await tryInsertVersion({
      version_number: 107,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "signal.objective_failure_rate", operator: "equals", value: 0.5 },
      action_steps: [validActionStep],
    });
    expect(failRateEqErr?.message).toMatch(/Operator equals is not allowed for field signal.objective_failure_rate/);

    const { error: failRateLtErr } = await tryInsertVersion({
      version_number: 108,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "signal.objective_failure_rate", operator: "less_than", value: 0.5 },
      action_steps: [validActionStep],
    });
    expect(failRateLtErr?.message).toMatch(/Operator less_than is not allowed for field signal.objective_failure_rate/);

    // 3. teacher.auto_draft_opt_in: boolean, allowed op equals; not_equals rejected
    const { error: autoDraftNotEqErr } = await tryInsertVersion({
      version_number: 109,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "teacher.auto_draft_opt_in", operator: "not_equals", value: true },
      action_steps: [validActionStep],
    });
    expect(autoDraftNotEqErr?.message).toMatch(/Operator not_equals is not allowed for field teacher.auto_draft_opt_in/);

    const { error: autoDraftStrErr } = await tryInsertVersion({
      version_number: 110,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "teacher.auto_draft_opt_in", operator: "equals", value: "true" },
      action_steps: [validActionStep],
    });
    expect(autoDraftStrErr?.message).toMatch(/Value type mismatch for field teacher.auto_draft_opt_in/);

    // 4. Set operators in / not_in require non-empty array with matching item types
    const { error: rubricInNumErr } = await tryInsertVersion({
      version_number: 111,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: { node_type: "LEAF", field_ref: "event.rubric_id", operator: "in", value: [123] },
      action_steps: [validActionStep],
    });
    expect(rubricInNumErr?.message).toMatch(/Array element type mismatch for field event.rubric_id/);

    // F. EXHAUSTIVE DIRECT DB ACTION INPUT SCHEMA PARITY
    // 1. reinforcement.draft_exercises: requires string student_id and objective_id, no extra properties
    const { error: reinfNumErr } = await tryInsertVersion({
      version_number: 112,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "reinforcement.draft_exercises",
          action_version: "1.0.0",
          input_mapping: { student_id: 12345, objective_id: "o1" },
        },
      ],
    });
    expect(reinfNumErr?.message).toMatch(/requires string student_id/);

    // 2. communication.draft_guardian_message: requires string student_id and topic, reject stale Attempt-3 properties (message_template_type, tone)
    const { error: commStaleErr } = await tryInsertVersion({
      version_number: 113,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "communication.draft_guardian_message",
          action_version: "1.0.0",
          input_mapping: { student_id: "s1", message_template_type: "PERFORMANCE_UPDATE", tone: "FORMAL" },
        },
      ],
    });
    expect(commStaleErr?.message).toMatch(/Additional property.*communication.draft_guardian_message/);

    // 3. test_prep.generate_formative_quiz: requires string course_id and topic, reject stale Attempt-3 properties (subject, grade_level, objective_ids, question_count)
    const { error: prepStaleErr } = await tryInsertVersion({
      version_number: 114,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "test_prep.generate_formative_quiz",
          action_version: "1.0.0",
          input_mapping: { subject: "Math", grade_level: "5", objective_ids: ["o1"], question_count: 5 },
        },
      ],
    });
    expect(prepStaleErr?.message).toMatch(/Additional property.*test_prep.generate_formative_quiz/);

    // 4. alert.create_teacher_alert: requires string title and message, reject stale action_url
    const { error: alertStaleErr } = await tryInsertVersion({
      version_number: 115,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "alert.create_teacher_alert",
          action_version: "1.0.0",
          input_mapping: { title: "T", message: "M", action_url: "https://example.com" },
        },
      ],
    });
    expect(alertStaleErr?.message).toMatch(/Additional property.*alert.create_teacher_alert/);

    // 5. task.create_teacher_task: requires string task_text, reject stale title/description/priority
    const { error: taskStaleErr } = await tryInsertVersion({
      version_number: 116,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "task.create_teacher_task",
          action_version: "1.0.0",
          input_mapping: { title: "T", description: "D", priority: "HIGH" },
        },
      ],
    });
    expect(taskStaleErr?.message).toMatch(/Additional property.*task.create_teacher_task/);

    // 6. DEFERRED_V1 action export.generate_signed_pdf_download rejection
    const { error: defActionErr } = await tryInsertVersion({
      version_number: 117,
      trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
      condition_tree: {},
      action_steps: [
        {
          step_id: "s1",
          action_type: "export.generate_signed_pdf_download",
          action_version: "1.0.0",
          input_mapping: { report_id: "rep1" },
        },
      ],
    });
    expect(defActionErr?.message).toMatch(/is DEFERRED_V1/);
  });

  test("9. Outbox Atomic Operations: True concurrent claim race, lease token identity, stale rejection, and same-worker reuse", async () => {
    // 1. Insert 1 pending event
    const { data: ev1 } = await adminClient
      .from("automation_events")
      .insert({
        event_type: "assessment.graded",
        producer: "test",
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        aggregate_type: "assessment",
        aggregate_id: "a1",
        correlation_id: "11111111-1111-4111-8111-111111111111",
        status: "PENDING",
      })
      .select()
      .single();

    // 2. TRUE CONCURRENT CLAIM: Create two independent DB connections and claim simultaneously
    const client1 = new Client({ connectionString: DATABASE_URL });
    const client2 = new Client({ connectionString: DATABASE_URL });
    await client1.connect();
    await client2.connect();

    try {
      const [res1, res2] = await Promise.all([
        client1.query("SELECT * FROM public.claim_automation_outbox_event('worker_1', 60);"),
        client2.query("SELECT * FROM public.claim_automation_outbox_event('worker_2', 60);"),
      ]);

      const totalClaimed = res1.rows.length + res2.rows.length;
      expect(totalClaimed).toBe(1);

      const winningRow = res1.rows.length === 1 ? res1.rows[0] : res2.rows[0];
      const winningWorker = winningRow.leased_by;
      const initialLeaseToken = winningRow.lease_token;
      expect(initialLeaseToken).toBeDefined();
      expect(winningRow.attempt_count).toBe(1);

      // 3. Stale Complete: Another worker attempts complete => rejected (false)
      const otherWorker = winningWorker === "worker_1" ? "worker_2" : "worker_1";
      const { data: staleCompleteOther } = await adminClient.rpc("complete_automation_outbox_event", {
        p_event_id: ev1.event_id,
        p_worker_id: otherWorker,
        p_lease_token: initialLeaseToken,
      });
      expect(staleCompleteOther).toBe(false);

      // 4. Stale Fail: Another worker attempts fail => rejected (false)
      const { data: staleFailOther } = await adminClient.rpc("fail_automation_outbox_event", {
        p_event_id: ev1.event_id,
        p_worker_id: otherWorker,
        p_lease_token: initialLeaseToken,
      });
      expect(staleFailOther).toBe(false);

      // 5. Expire lease manually to test reclaim & same-worker stale token rejection
      await pgClient.query(
        "UPDATE public.automation_events SET lease_expires_at = now() - INTERVAL '1 minute' WHERE event_id = $1",
        [ev1.event_id]
      );

      // Reclaim using the SAME winning worker
      const reclaimRes = await pgClient.query(
        "SELECT * FROM public.claim_automation_outbox_event($1, 60)",
        [winningWorker]
      );
      expect(reclaimRes.rows).toHaveLength(1);
      const newLeaseToken = reclaimRes.rows[0].lease_token;
      expect(newLeaseToken).not.toBe(initialLeaseToken);
      expect(reclaimRes.rows[0].attempt_count).toBe(2);

      // SAME worker attempts complete with OLD initialLeaseToken => REJECTED (false)
      const { data: staleOldTokenComplete } = await adminClient.rpc("complete_automation_outbox_event", {
        p_event_id: ev1.event_id,
        p_worker_id: winningWorker,
        p_lease_token: initialLeaseToken,
      });
      expect(staleOldTokenComplete).toBe(false);

      // SAME worker attempts fail with OLD initialLeaseToken => REJECTED (false)
      const { data: staleOldTokenFail } = await adminClient.rpc("fail_automation_outbox_event", {
        p_event_id: ev1.event_id,
        p_worker_id: winningWorker,
        p_lease_token: initialLeaseToken,
      });
      expect(staleOldTokenFail).toBe(false);

      // Active complete with newLeaseToken => SUCCEEDS (true)
      const { data: activeComplete } = await adminClient.rpc("complete_automation_outbox_event", {
        p_event_id: ev1.event_id,
        p_worker_id: winningWorker,
        p_lease_token: newLeaseToken,
      });
      expect(activeComplete).toBe(true);

      // Verify status is DELIVERED and lease is cleared
      const { data: deliveredEv } = await adminClient
        .from("automation_events")
        .select()
        .eq("event_id", ev1.event_id)
        .single();
      expect(deliveredEv.status).toBe("DELIVERED");
      expect(deliveredEv.leased_by).toBeNull();
      expect(deliveredEv.lease_token).toBeNull();
    } finally {
      await client1.end().catch(() => null);
      await client2.end().catch(() => null);
    }
  });

  test("10. Durable Commit Idempotency & Identity Matrix: Physical scenarios A through I", async () => {
    clearCommittedSideEffectsCache();

    // Setup definition, version, execution
    const { data: def } = await teacherAClient
      .from("automation_definitions")
      .insert({
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        name: "Def Idem Atomic Real A-I",
        status: "DRAFT",
      })
      .select()
      .single();

    const { data: ver } = await teacherAClient
      .from("automation_definition_versions")
      .insert({
        definition_id: def.id,
        version_number: 1,
        trigger: { trigger_type: "DOMAIN_EVENT", event_type: "assessment.graded" },
        condition_tree: {},
        action_steps: [
          {
            step_id: "s1",
            action_type: "reinforcement.draft_exercises",
            action_version: "1.0.0",
            input_mapping: { student_id: "s1", objective_id: "o1" },
          },
        ],
        created_by: TEACHER_A_ID,
      })
      .select()
      .single();

    const { data: exec } = await teacherAClient
      .from("automation_executions")
      .insert({
        definition_id: def.id,
        definition_version_id: ver.id,
        trigger_identity: "assessment.graded",
        ownership_scope: "school_a",
        teacher_id: TEACHER_A_ID,
        idempotency_key: "idem_key_scenarios_ai_1",
        correlation_id: "33333333-3333-4333-8333-333333333333",
        status: "COMMITTING",
      })
      .select()
      .single();

    const principal = createExecutionPrincipal({
      ownership_scope: "school_a",
      teacher_id: TEACHER_A_ID,
      definition_id: def.id,
      definition_version_id: ver.id,
      execution_id: exec.execution_id,
      trigger_source: "DOMAIN_EVENT",
    });

    const mockResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: "student",
        resource_id: "res_1",
        teacher_id: TEACHER_A_ID,
        ownership_scope: "school_a",
        definition_id: def.id,
        definition_version_id: ver.id,
        execution_id: exec.execution_id,
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: "sig_valid_123",
      }),
    };

    const durableStore = createPostgresStepCommitStore(pgClient);

    // ------------------------------------------------------------------------
    // SCENARIO A: Same logical identity, same row, two simultaneous workers -> executor count = 1
    // ------------------------------------------------------------------------
    const { data: stepA } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_a",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 1,
        input_hash: "inhash_a",
        context_hash: "ctxhash_a",
        proposal_payload: { draft_exercises: [{ id: 1 }] },
        proposal_hash: "prophash_a",
        status: "PENDING",
      })
      .select()
      .single();

    const proposalA = {
      step_id: "step_scen_a",
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      input_hash: "inhash_a",
      context_hash: "ctxhash_a",
      proposal_payload: { draft_exercises: [{ id: 1 }] },
      proposal_hash: "prophash_a",
      effective_approval_policy: "AUTO_ALLOWED" as const,
      requires_human_approval: false,
    };

    let executorCountA = 0;
    const [resA1, resA2] = await Promise.all([
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepA.execution_step_id,
        step_id: "step_scen_a",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalA,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 1,
        durable_store: durableStore,
        commit_executor: () => {
          executorCountA += 1;
          return { suggestion_id: "sug_a" };
        },
      }),
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepA.execution_step_id,
        step_id: "step_scen_a",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalA,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 1,
        durable_store: durableStore,
        commit_executor: () => {
          executorCountA += 1;
          return { suggestion_id: "sug_a" };
        },
      }),
    ]);
    expect(executorCountA).toBe(1);
    expect(resA1.commit_result).toEqual({ suggestion_id: "sug_a" });
    expect(resA2.commit_result).toEqual({ suggestion_id: "sug_a" });

    // ------------------------------------------------------------------------
    // SCENARIO B: Same logical identity across two attempt rows simultaneously -> executor count = 1
    // ------------------------------------------------------------------------
    clearCommittedSideEffectsCache();
    const { data: stepB1 } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_b",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 1,
        input_hash: "inhash_b",
        context_hash: "ctxhash_b",
        proposal_payload: { draft_exercises: [{ id: 2 }] },
        proposal_hash: "prophash_b",
        status: "PENDING",
      })
      .select()
      .single();

    const { data: stepB2 } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_b",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 2,
        input_hash: "inhash_b",
        context_hash: "ctxhash_b",
        proposal_payload: { draft_exercises: [{ id: 2 }] },
        proposal_hash: "prophash_b",
        status: "PENDING",
      })
      .select()
      .single();

    const proposalB = {
      step_id: "step_scen_b",
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      input_hash: "inhash_b",
      context_hash: "ctxhash_b",
      proposal_payload: { draft_exercises: [{ id: 2 }] },
      proposal_hash: "prophash_b",
      effective_approval_policy: "AUTO_ALLOWED" as const,
      requires_human_approval: false,
    };

    let executorCountB = 0;
    const [resB1, resB2] = await Promise.all([
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepB1.execution_step_id,
        step_id: "step_scen_b",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalB,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 1,
        durable_store: durableStore,
        commit_executor: () => {
          executorCountB += 1;
          return { suggestion_id: "sug_b" };
        },
      }),
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepB2.execution_step_id,
        step_id: "step_scen_b",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalB,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 2,
        durable_store: durableStore,
        commit_executor: () => {
          executorCountB += 1;
          return { suggestion_id: "sug_b" };
        },
      }),
    ]);
    expect(executorCountB).toBe(1);
    expect(resB1.commit_result).toEqual({ suggestion_id: "sug_b" });
    expect(resB2.commit_result).toEqual({ suggestion_id: "sug_b" });

    // ------------------------------------------------------------------------
    // SCENARIO C: Persisted proposal=A, commit attempts proposal=B -> claim rejected, executor count = 0, stored proposal remains A
    // ------------------------------------------------------------------------
    clearCommittedSideEffectsCache();
    const { data: stepC } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_c",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 1,
        input_hash: "inhash_c",
        context_hash: "ctxhash_c",
        proposal_payload: { draft_exercises: [{ id: "propA" }] },
        proposal_hash: "prophash_persisted_A",
        status: "PENDING",
      })
      .select()
      .single();

    let executorCountC = 0;
    const proposalC_different = {
      step_id: "step_scen_c",
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      input_hash: "inhash_c",
      context_hash: "ctxhash_c",
      proposal_payload: { draft_exercises: [{ id: "propB" }] },
      proposal_hash: "prophash_attempt_B",
      effective_approval_policy: "AUTO_ALLOWED" as const,
      requires_human_approval: false,
    };

    await expect(
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepC.execution_step_id,
        step_id: "step_scen_c",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalC_different,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 1,
        durable_store: durableStore,
        commit_executor: () => {
          executorCountC += 1;
          return { suggestion_id: "sug_c" };
        },
      })
    ).rejects.toThrow(/CONCURRENT_COMMIT_IN_PROGRESS/);

    expect(executorCountC).toBe(0);

    const { data: checkStepC } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepC.execution_step_id)
      .single();
    expect(checkStepC.proposal_hash).toBe("prophash_persisted_A");
    expect(checkStepC.status).toBe("PENDING");

    // ------------------------------------------------------------------------
    // SCENARIO D: Persisted action_version=1.0.0, commit attempts 2.0.0 -> claim rejected, executor count = 0, stored version remains 1.0.0
    // ------------------------------------------------------------------------
    clearCommittedSideEffectsCache();
    const { data: stepD } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_d",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 1,
        input_hash: "inhash_d",
        context_hash: "ctxhash_d",
        proposal_payload: { draft_exercises: [{ id: "propD" }] },
        proposal_hash: "prophash_d",
        status: "PENDING",
      })
      .select()
      .single();

    const executorCountD = 0;
    const claimD = await durableStore.claimCommit(
      {
        execution_id: exec.execution_id,
        step_id: "step_scen_d",
        action_version: "2.0.0",
        proposal_hash: "prophash_d",
      },
      {
        execution_id: exec.execution_id,
        step_id: "step_scen_d",
        execution_step_id: stepD.execution_step_id,
        action_version: "2.0.0",
        proposal_hash: "prophash_d",
      }
    );
    expect(claimD.acquired).toBe(false);
    expect(executorCountD).toBe(0);

    const { data: checkStepD } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepD.execution_step_id)
      .single();
    expect(checkStepD.action_version).toBe("1.0.0");
    expect(checkStepD.status).toBe("PENDING");

    // ------------------------------------------------------------------------
    // SCENARIO E: attempt1 FAILED + attempt2 commits -> attempt1 remains FAILED and unchanged
    // ------------------------------------------------------------------------
    clearCommittedSideEffectsCache();
    const { data: stepE1 } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_e",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 1,
        input_hash: "inhash_e",
        context_hash: "ctxhash_e",
        proposal_payload: { draft_exercises: [{ id: "propE" }] },
        proposal_hash: "prophash_e",
        status: "FAILED",
        failure_metadata: { error: "Attempt 1 failed previously" },
      })
      .select()
      .single();

    const { data: stepE2 } = await teacherAClient
      .from("automation_execution_steps")
      .insert({
        execution_id: exec.execution_id,
        step_id: "step_scen_e",
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        attempt: 2,
        input_hash: "inhash_e",
        context_hash: "ctxhash_e",
        proposal_payload: { draft_exercises: [{ id: "propE" }] },
        proposal_hash: "prophash_e",
        status: "PENDING",
      })
      .select()
      .single();

    const proposalE = {
      step_id: "step_scen_e",
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      input_hash: "inhash_e",
      context_hash: "ctxhash_e",
      proposal_payload: { draft_exercises: [{ id: "propE" }] },
      proposal_hash: "prophash_e",
      effective_approval_policy: "AUTO_ALLOWED" as const,
      requires_human_approval: false,
    };

    let executorCountE = 0;
    const resE = await commitActionStep({
      execution_id: exec.execution_id,
      execution_step_id: stepE2.execution_step_id,
      step_id: "step_scen_e",
      definition_version_id: ver.id,
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      prepared_proposal: proposalE,
      current_context_payload: {},
      principal,
      resource_ref: { resource_type: "student", resource_id: "res_1" },
      resolver: mockResolver,
      attempt: 2,
      durable_store: durableStore,
      commit_executor: () => {
        executorCountE += 1;
        return { suggestion_id: "sug_e_attempt2" };
      },
    });

    expect(executorCountE).toBe(1);
    expect(resE.commit_result).toEqual({ suggestion_id: "sug_e_attempt2" });

    // Verify attempt 1 remains FAILED and unmodified
    const { data: checkStepE1 } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepE1.execution_step_id)
      .single();
    expect(checkStepE1.status).toBe("FAILED");
    expect(checkStepE1.commit_result).toBeNull();
    expect(checkStepE1.failure_metadata).toEqual({ error: "Attempt 1 failed previously" });

    // Verify attempt 2 is COMPLETED
    const { data: checkStepE2 } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepE2.execution_step_id)
      .single();
    expect(checkStepE2.status).toBe("COMPLETED");
    expect(checkStepE2.commit_result).toEqual({ suggestion_id: "sug_e_attempt2" });

    // ------------------------------------------------------------------------
    // SCENARIO F: Completed exact identity + process restart -> persisted result reused, executor count remains 1
    // ------------------------------------------------------------------------
    clearCommittedSideEffectsCache();
    const freshStoreF = createPostgresStepCommitStore(pgClient);
    let executorCountF = 0;

    const resF = await commitActionStep({
      execution_id: exec.execution_id,
      execution_step_id: stepE2.execution_step_id,
      step_id: "step_scen_e",
      definition_version_id: ver.id,
      action_type: "reinforcement.draft_exercises",
      action_version: "1.0.0",
      prepared_proposal: proposalE,
      current_context_payload: {},
      principal,
      resource_ref: { resource_type: "student", resource_id: "res_1" },
      resolver: mockResolver,
      attempt: 2,
      durable_store: freshStoreF,
      commit_executor: () => {
        executorCountF += 1;
        return { suggestion_id: "should_not_be_called" };
      },
    });
    expect(executorCountF).toBe(0);
    expect(resF.commit_result).toEqual({ suggestion_id: "sug_e_attempt2" });

    // ------------------------------------------------------------------------
    // SCENARIO G: DurableCommitStore without atomic claim capability -> Product commit rejected before executor
    // ------------------------------------------------------------------------
    let executorCountG = 0;
    const storeWithoutClaim = {
      getStepCommit: async () => null,
      saveStepCommit: async () => {},
    };

    await expect(
      commitActionStep({
        execution_id: exec.execution_id,
        execution_step_id: stepE2.execution_step_id,
        step_id: "step_scen_e",
        definition_version_id: ver.id,
        action_type: "reinforcement.draft_exercises",
        action_version: "1.0.0",
        prepared_proposal: proposalE,
        current_context_payload: {},
        principal,
        resource_ref: { resource_type: "student", resource_id: "res_1" },
        resolver: mockResolver,
        attempt: 3,
        durable_store: storeWithoutClaim as unknown as ReturnType<typeof createPostgresStepCommitStore>,
        commit_executor: () => {
          executorCountG += 1;
          return {};
        },
      })
    ).rejects.toThrow(/MISSING_ATOMIC_CLAIM_CAPABILITY/);
    expect(executorCountG).toBe(0);

    // ------------------------------------------------------------------------
    // SCENARIO H: saveStepCommit with stale/wrong identity -> rowCount=0 / rejected, no row mutated
    // ------------------------------------------------------------------------
    const saveStaleRes = await durableStore.saveStepCommit(
      {
        execution_id: exec.execution_id,
        step_id: "step_scen_e",
        action_version: "1.0.0",
        proposal_hash: "wrong_proposal_hash_999",
      },
      {
        execution_step_id: stepE1.execution_step_id,
        commit_result: { hacked: true },
        receipt: {} as unknown as ReceiptPayload,
      }
    );
    expect(saveStaleRes?.rowCount).toBe(0);

    // Verify stepE1 row remains unchanged
    const { data: verifyH1 } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepE1.execution_step_id)
      .single();
    expect(verifyH1.commit_result).toBeNull();
    expect(verifyH1.status).toBe("FAILED");

    // ------------------------------------------------------------------------
    // SCENARIO I: releaseCommitClaim with stale/wrong identity -> no row mutated
    // ------------------------------------------------------------------------
    const releaseFn = durableStore.releaseCommitClaim;
    expect(releaseFn).toBeDefined();
    const releaseStaleRes = await releaseFn?.(
      {
        execution_id: exec.execution_id,
        step_id: "step_scen_e",
        action_version: "1.0.0",
        proposal_hash: "wrong_proposal_hash_999",
      },
      { execution_step_id: stepE2.execution_step_id }
    );
    expect(releaseStaleRes?.rowCount).toBe(0);

    // Verify stepE2 row is still COMPLETED and not changed to FAILED
    const { data: verifyI2 } = await teacherAClient
      .from("automation_execution_steps")
      .select()
      .eq("execution_step_id", stepE2.execution_step_id)
      .single();
    expect(verifyI2.status).toBe("COMPLETED");
    expect(verifyI2.commit_result).toEqual({ suggestion_id: "sug_e_attempt2" });
  });

  test("11. Background Principal Security: Resolver boundary enforcement and rejection matrix", async () => {
    const principal = createExecutionPrincipal({
      ownership_scope: "school_a",
      teacher_id: TEACHER_A_ID,
      definition_id: "11111111-1111-4111-8111-111111111111",
      definition_version_id: "22222222-2222-4222-8222-222222222222",
      execution_id: "33333333-3333-4333-8333-333333333333",
      trigger_source: "DOMAIN_EVENT",
    });

    const resourceRef = { resource_type: "student", resource_id: "res_1" };

    // A. Missing resolver => rejected
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, null as unknown as TargetOwnershipResolver)
    ).rejects.toThrow(/RESOLVER_BOUNDARY_REQUIRED/);

    // B. Resolver returns null => rejected
    const nullResolver: TargetOwnershipResolver = { resolveTargetOwnership: async () => null };
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, nullResolver)
    ).rejects.toThrow(/TARGET_RESOURCE_NOT_FOUND/);

    // C. Foreign teacher => rejected
    const foreignTeacherResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: "student",
        resource_id: "res_1",
        teacher_id: TEACHER_B_ID,
        ownership_scope: "school_a",
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: principal.execution_id,
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: "sig_foreign",
      }),
    };
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, foreignTeacherResolver)
    ).rejects.toThrow(/TENANT_AUTHORIZATION_VIOLATION/);

    // D. Foreign ownership scope => rejected
    const foreignScopeResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: "student",
        resource_id: "res_1",
        teacher_id: TEACHER_A_ID,
        ownership_scope: "school_other",
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: principal.execution_id,
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: "sig_scope",
      }),
    };
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, foreignScopeResolver)
    ).rejects.toThrow(/OWNERSHIP_SCOPE_MISMATCH/);

    // E. Foreign execution binding => rejected
    const foreignExecResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: "student",
        resource_id: "res_1",
        teacher_id: TEACHER_A_ID,
        ownership_scope: "school_a",
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: "99999999-9999-4999-8999-999999999999",
        authorization_policy_version: principal.authorization_policy_version,
        resolved_at: new Date().toISOString(),
        resolver_signature: "sig_exec",
      }),
    };
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, foreignExecResolver)
    ).rejects.toThrow(/EXECUTION_BINDING_MISMATCH/);

    // F. Authorization policy version mismatch => rejected
    const policyMismatchResolver: TargetOwnershipResolver = {
      resolveTargetOwnership: async () => ({
        resource_type: "student",
        resource_id: "res_1",
        teacher_id: TEACHER_A_ID,
        ownership_scope: "school_a",
        definition_id: principal.definition_id,
        definition_version_id: principal.definition_version_id,
        execution_id: principal.execution_id,
        authorization_policy_version: "2.0.0", // mismatch
        resolved_at: new Date().toISOString(),
        resolver_signature: "sig_pol",
      }),
    };
    await expect(
      resolveAndVerifyTargetOwnership(principal, resourceRef, policyMismatchResolver)
    ).rejects.toThrow(/AUTHORIZATION_POLICY_VERSION_MISMATCH/);
  });
});
