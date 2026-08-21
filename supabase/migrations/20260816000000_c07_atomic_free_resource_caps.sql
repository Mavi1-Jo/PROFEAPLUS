-- ====================================================================
-- MIGRATION: 20260816000000_c07_atomic_free_resource_caps.sql
-- PURPOSE: Atomic database-level enforcement of C07 Free plan resource caps
-- GUARANTEE: Concurrent requests cannot exceed Free maxima under race conditions
-- ====================================================================

-- 1. Helper function: determine if user is on Free plan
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
    RETURN true;
  END IF;

  IF v_admin_override = true OR v_plan = 'admin' THEN
    RETURN false;
  END IF;

  IF v_plan = 'profea_plus' AND v_status = 'active' THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- 2. Trigger Function: enforce atomic resource limits for Free tier
CREATE OR REPLACE FUNCTION public.enforce_c07_atomic_resource_caps()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid := NEW.user_id;
  v_count integer;
  v_month_start timestamptz := date_trunc('month', now());
  v_month_end timestamptz := (date_trunc('month', now()) + interval '1 month - 1 microsecond');
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Paid / Admin users bypass Free caps
  IF NOT public.is_free_user(v_user_id) THEN
    RETURN NEW;
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'courses' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_courses_' || v_user_id::text));
      SELECT count(*) INTO v_count FROM public.courses WHERE user_id = v_user_id;
      IF v_count >= 1 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: courses (max 1)';
      END IF;

    WHEN 'students' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_students_' || v_user_id::text));
      SELECT count(*) INTO v_count FROM public.students WHERE user_id = v_user_id;
      IF v_count >= 30 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: students (max 30)';
      END IF;

    WHEN 'monthly_plans' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_monthly_plans_' || v_user_id::text));
      SELECT count(*) INTO v_count
      FROM public.monthly_plans
      WHERE user_id = v_user_id
        AND created_at >= v_month_start
        AND created_at <= v_month_end;
      IF v_count >= 1 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: monthly_plannings (max 1/month)';
      END IF;

    WHEN 'monthly_plan_weeks' THEN
      IF NEW.status IN ('generated', 'in_use', 'completed', 'generating') AND
         (TG_OP = 'INSERT' OR OLD.status NOT IN ('generated', 'in_use', 'completed', 'generating')) THEN
        PERFORM pg_advisory_xact_lock(hashtext('c07_monthly_plan_weeks_' || v_user_id::text));
        SELECT count(*) INTO v_count
        FROM public.monthly_plan_weeks
        WHERE user_id = v_user_id
          AND status IN ('generated', 'in_use', 'completed', 'generating')
          AND created_at >= v_month_start
          AND created_at <= v_month_end;
        IF v_count >= 2 THEN
          RAISE EXCEPTION 'LIMIT_EXCEEDED: weekly_plannings (max 2/month)';
        END IF;
      END IF;

    WHEN 'test_prep_documents' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_test_prep_' || v_user_id::text));
      SELECT count(*) INTO v_count
      FROM public.test_prep_documents
      WHERE user_id = v_user_id
        AND created_at >= v_month_start
        AND created_at <= v_month_end;
      IF v_count >= 2 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: test_preparations (max 2/month)';
      END IF;

    WHEN 'evaluations' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_evaluations_' || v_user_id::text));
      SELECT count(*) INTO v_count
      FROM public.evaluations
      WHERE user_id = v_user_id
        AND created_at >= v_month_start
        AND created_at <= v_month_end;
      IF v_count >= 2 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: evaluations (max 2/month)';
      END IF;

    WHEN 'ai_usage_events' THEN
      IF NEW.operation = 'export_document' THEN
        PERFORM pg_advisory_xact_lock(hashtext('c07_exports_' || v_user_id::text));
        SELECT count(*) INTO v_count
        FROM public.ai_usage_events
        WHERE user_id = v_user_id
          AND operation = 'export_document'
          AND created_at >= v_month_start
          AND created_at <= v_month_end;
        IF v_count >= 5 THEN
          RAISE EXCEPTION 'LIMIT_EXCEEDED: exports (max 5/month)';
        END IF;
      END IF;

    WHEN 'test_prep_share_links' THEN
      PERFORM pg_advisory_xact_lock(hashtext('c07_share_links_' || v_user_id::text));
      SELECT count(*) INTO v_count
      FROM public.test_prep_share_links
      WHERE user_id = v_user_id
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now());
      IF v_count >= 5 THEN
        RAISE EXCEPTION 'LIMIT_EXCEEDED: active_share_links (max 5 active)';
      END IF;
  END CASE;

  RETURN NEW;
END;
$$;

-- 3. Attach triggers to tables
DROP TRIGGER IF EXISTS trg_c07_enforce_courses_cap ON public.courses;
CREATE TRIGGER trg_c07_enforce_courses_cap
  BEFORE INSERT ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_students_cap ON public.students;
CREATE TRIGGER trg_c07_enforce_students_cap
  BEFORE INSERT ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_monthly_plans_cap ON public.monthly_plans;
CREATE TRIGGER trg_c07_enforce_monthly_plans_cap
  BEFORE INSERT ON public.monthly_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_weekly_plans_cap ON public.monthly_plan_weeks;
CREATE TRIGGER trg_c07_enforce_weekly_plans_cap
  BEFORE INSERT OR UPDATE OF status ON public.monthly_plan_weeks
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_test_prep_cap ON public.test_prep_documents;
CREATE TRIGGER trg_c07_enforce_test_prep_cap
  BEFORE INSERT ON public.test_prep_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_evaluations_cap ON public.evaluations;
CREATE TRIGGER trg_c07_enforce_evaluations_cap
  BEFORE INSERT ON public.evaluations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_exports_cap ON public.ai_usage_events;
CREATE TRIGGER trg_c07_enforce_exports_cap
  BEFORE INSERT ON public.ai_usage_events
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();

DROP TRIGGER IF EXISTS trg_c07_enforce_share_links_cap ON public.test_prep_share_links;
CREATE TRIGGER trg_c07_enforce_share_links_cap
  BEFORE INSERT ON public.test_prep_share_links
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_c07_atomic_resource_caps();
