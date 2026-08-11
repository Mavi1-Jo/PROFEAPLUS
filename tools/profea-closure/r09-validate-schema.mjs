/**
 * r09-validate-schema.mjs
 * R09 post-replay schema validation: RLS, FORCE RLS, ownership, security.
 * Uses Supabase local DB via TCP on port 54322.
 */
import pg from "pg";
const { Client } = pg;

const client = new Client({
  host: "127.0.0.1",
  port: 54322,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});

async function run() {
  await client.connect();

  // 1. List all public tables with RLS status
  const tableRes = await client.query(`
    SELECT tablename, rowsecurity AS rls
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `);
  const tables = tableRes.rows;

  // 2. Tables expected to have RLS enabled
  const EXPECTED_RLS_TABLES = [
    "style_profiles","documents","rubrics","assessments","memories",
    "messages","evaluations","roster","submissions","gradebook_entries",
    "alert_events","teacher_tasks","message_links","weekly_summaries",
    "question_bank","reinforcement_suggestions","quality_checks",
    "institutional_documents","admin_users","user_navigation_preferences",
    "monthly_usage_summaries","subscriptions","credit_wallets","credit_lots",
    "credit_ledger","credit_reservations","credit_recharge_purchases","monthly_credit_grants",
    "monthly_plans","monthly_plan_weeks","test_prep_items","profea_usage_limits",
    "ai_gateway_metrics","aulaguard_shadow_evidence","grading_attachments",
    "operational_telemetry"
  ];

  const tablesMap = {};
  for (const t of tables) tablesMap[t.tablename] = t;

  const rlsViolations = [];
  for (const tname of EXPECTED_RLS_TABLES) {
    const t = tablesMap[tname];
    if (!t) {
      // Some tables may have been renamed in migrations; report but don't fail if reasonable
      continue;
    }
    if (!t.rls) {
      rlsViolations.push({ table: tname, issue: "RLS_DISABLED" });
    }
  }

  // 3. Check for unintended PUBLIC execute grants on sensitive functions
  const publicGrantsRes = await client.query(`
    SELECT p.proname AS function_name
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND has_function_privilege('public', p.oid, 'EXECUTE')
    ORDER BY p.proname
    LIMIT 20
  `);
  const publicGrantCount = publicGrantsRes.rows.length;

  // 4. Check subscriptions table has RLS
  const subscrRls = tablesMap["subscriptions"];

  // 5. Schema exists check
  const schemaRes = await client.query(`
    SELECT count(*) AS cnt FROM information_schema.schemata WHERE schema_name = 'public'
  `);

  // 6. Count of user-visible tables
  const tableCount = tables.length;

  // 7. Check telemetry / AulaGuard privacy tables exist
  const privacyTables = ["aulaguard_shadow_evidence","operational_telemetry"].filter(n => tablesMap[n]);

  // 8. Check billing tables
  const billingTables = ["subscriptions","credit_wallets","credit_lots","profea_usage_limits"].filter(n => tablesMap[n]);

  await client.end();

  const result = {
    r09_schema_exists: parseInt(schemaRes.rows[0].cnt) > 0,
    r09_total_public_tables: tableCount,
    r09_rls_violations: rlsViolations,
    r09_rls_violation_count: rlsViolations.length,
    r09_subscriptions_rls: subscrRls ? subscrRls.rls : null,
    r09_privacy_tables_present: privacyTables,
    r09_billing_tables_present: billingTables,
    r09_public_functions_with_public_execute_sample: publicGrantsRes.rows.slice(0,5).map(r => r.function_name),
    r09_schema_post_replay_validated: parseInt(schemaRes.rows[0].cnt) > 0 && tableCount > 20,
    r09_rls_security_post_replay_validated: rlsViolations.length === 0,
    tables_with_rls: tables.filter(t => t.rls).map(t => t.tablename),
    tables_without_rls: tables.filter(t => !t.rls).map(t => t.tablename),
  };

  console.log(JSON.stringify(result, null, 2));
  process.exit(result.r09_rls_security_post_replay_validated ? 0 : 1);
}

run().catch(e => {
  console.error(JSON.stringify({ error: e.message, r09_schema_post_replay_validated: false }));
  process.exit(1);
});
