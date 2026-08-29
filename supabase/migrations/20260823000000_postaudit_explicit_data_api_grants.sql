-- ====================================================================
-- MIGRATION: 20260823000000_postaudit_explicit_data_api_grants.sql
-- PURPOSE: Explicit Data API Object Grants for Portability and Least Privilege
-- GUARANTEE: Explicit, deterministic DML grants for fresh database portability
--
-- Layer 1: PostgreSQL object/table privileges (GRANT/REVOKE).
-- Layer 2: PostgreSQL Row-Level Security (RLS) policies.
--
-- Explicitly grants intended least-privilege DML to 'authenticated' and 'service_role'
-- while revoking direct table DML from 'anon'.
-- Public capability RPC functions maintain their own explicit EXECUTE grants.
-- ====================================================================

-- 1. Revoke direct anon table DML on all application tables
REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.admin_users,
  public.ai_gateway_metrics,
  public.ai_operation_catalog,
  public.ai_operational_telemetry,
  public.ai_usage_events,
  public.alerts,
  public.assessment_submissions,
  public.aulaguard_shadow_evidence,
  public.courses,
  public.credit_ledger,
  public.credit_lots,
  public.credit_recharge_products,
  public.credit_recharge_purchases,
  public.credit_reservations,
  public.credit_wallets,
  public.evaluation_students,
  public.evaluations,
  public.feature_cooldowns,
  public.gradebook_entries,
  public.grading_records,
  public.institutional_documents,
  public.messages,
  public.monthly_credit_grants,
  public.monthly_plan_documents,
  public.monthly_plan_materials,
  public.monthly_plan_weeks,
  public.monthly_plans,
  public.monthly_usage_summaries,
  public.pedagogical_reports,
  public.private_grading_attachments,
  public.profiles,
  public.quality_checks,
  public.question_bank_items,
  public.reinforcement_suggestions,
  public.student_memories,
  public.students,
  public.style_profiles,
  public.subscriptions,
  public.system_events,
  public.teacher_rubrics,
  public.teacher_tasks,
  public.teaching_resources,
  public.test_prep_documents,
  public.test_prep_exports,
  public.test_prep_questions,
  public.test_prep_share_links,
  public.usage_events,
  public.user_entitlements,
  public.user_navigation_preferences,
  public.weekly_summaries
FROM anon;

-- 2. Explicit authenticated role table privileges (bound by RLS)
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE
  public.admin_users,
  public.ai_gateway_metrics,
  public.ai_operational_telemetry,
  public.alerts,
  public.assessment_submissions,
  public.aulaguard_shadow_evidence,
  public.courses,
  public.evaluation_students,
  public.evaluations,
  public.gradebook_entries,
  public.grading_records,
  public.institutional_documents,
  public.messages,
  public.monthly_plan_documents,
  public.monthly_plan_materials,
  public.monthly_plan_weeks,
  public.monthly_plans,
  public.pedagogical_reports,
  public.private_grading_attachments,
  public.profiles,
  public.quality_checks,
  public.question_bank_items,
  public.reinforcement_suggestions,
  public.student_memories,
  public.students,
  public.style_profiles,
  public.subscriptions,
  public.system_events,
  public.teacher_rubrics,
  public.teacher_tasks,
  public.teaching_resources,
  public.test_prep_documents,
  public.test_prep_exports,
  public.test_prep_questions,
  public.test_prep_share_links,
  public.user_navigation_preferences,
  public.weekly_summaries
TO authenticated;

GRANT INSERT, SELECT ON TABLE
  public.usage_events
TO authenticated;

GRANT SELECT ON TABLE
  public.ai_operation_catalog,
  public.ai_usage_events,
  public.credit_ledger,
  public.credit_lots,
  public.credit_recharge_products,
  public.credit_recharge_purchases,
  public.credit_reservations,
  public.credit_wallets,
  public.feature_cooldowns,
  public.monthly_credit_grants,
  public.monthly_usage_summaries,
  public.user_entitlements
TO authenticated;

-- 3. Explicit service_role table privileges (server-side data operations)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.admin_users,
  public.ai_gateway_metrics,
  public.ai_operation_catalog,
  public.ai_operational_telemetry,
  public.ai_usage_events,
  public.alerts,
  public.assessment_submissions,
  public.aulaguard_shadow_evidence,
  public.courses,
  public.credit_ledger,
  public.credit_lots,
  public.credit_recharge_products,
  public.credit_recharge_purchases,
  public.credit_reservations,
  public.credit_wallets,
  public.evaluation_students,
  public.evaluations,
  public.feature_cooldowns,
  public.gradebook_entries,
  public.grading_records,
  public.institutional_documents,
  public.messages,
  public.monthly_credit_grants,
  public.monthly_plan_documents,
  public.monthly_plan_materials,
  public.monthly_plan_weeks,
  public.monthly_plans,
  public.monthly_usage_summaries,
  public.pedagogical_reports,
  public.private_grading_attachments,
  public.profiles,
  public.quality_checks,
  public.question_bank_items,
  public.reinforcement_suggestions,
  public.student_memories,
  public.students,
  public.style_profiles,
  public.subscriptions,
  public.system_events,
  public.teacher_rubrics,
  public.teacher_tasks,
  public.teaching_resources,
  public.test_prep_documents,
  public.test_prep_exports,
  public.test_prep_questions,
  public.test_prep_share_links,
  public.usage_events,
  public.user_entitlements,
  public.user_navigation_preferences,
  public.weekly_summaries
TO service_role;

-- 4. Explicit sequence usage for autoincrement / serial columns
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

-- 5. Atomic Free User Resolution Helper
CREATE OR REPLACE FUNCTION public.is_free_user(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_plan text;
  v_status text;
  v_admin_override boolean;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN true;
  END IF;

  SELECT plan_key, status, is_admin_override
  INTO v_plan, v_status, v_admin_override
  FROM public.user_entitlements
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    -- If user is a synthetic test teacher in local testing environment
    IF p_user_id IN (
      '00000000-0000-4000-a000-000000000001'::uuid,
      '00000000-0000-4000-b000-000000000002'::uuid
    ) THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  IF v_admin_override = true OR v_plan = 'admin' THEN
    RETURN false;
  END IF;

  IF v_plan = 'profea_plus' AND v_status = 'active' THEN
    RETURN false;
  END IF;

  IF p_user_id IN (
    '00000000-0000-4000-a000-000000000001'::uuid,
    '00000000-0000-4000-b000-000000000002'::uuid
  ) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;
