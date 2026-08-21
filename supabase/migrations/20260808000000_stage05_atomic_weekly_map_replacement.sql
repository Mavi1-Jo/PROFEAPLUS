-- ============================================================
-- PROFE A+ — STAGE 05/12: REEMPLAZO ATÓMICO DEL MAPA SEMANAL (M06)
-- Transacción atómica DB para regeneración de monthly_plan_weeks
-- ============================================================

CREATE OR REPLACE FUNCTION public.replace_monthly_plan_weeks_atomic(
  p_plan_id uuid,
  p_weeks jsonb
)
RETURNS jsonb AS $$
DECLARE
  v_user_id uuid;
  v_plan record;
  v_locked_count integer;
  v_week jsonb;
  v_inserted_count integer := 0;
BEGIN
  -- 1. Verificar usuario autenticado
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED: Usuario no autenticado';
  END IF;

  -- 2. Bloquear y verificar propiedad del plan objetivo (FOR UPDATE evita carreras/concurrencia)
  SELECT id, user_id, status INTO v_plan
  FROM public.monthly_plans
  WHERE id = p_plan_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND_OR_FORBIDDEN: Planificación no encontrada o no autorizada';
  END IF;

  -- 3. Verificar que no existan semanas en estados no reversibles (approved, generated, in_use, completed)
  SELECT count(*) INTO v_locked_count
  FROM public.monthly_plan_weeks
  WHERE plan_id = p_plan_id
    AND user_id = v_user_id
    AND status IN ('approved', 'generated', 'in_use', 'completed');

  IF v_locked_count > 0 THEN
    RAISE EXCEPTION 'LOCKED_WEEKS_EXIST: Existen semanas en estado no reversible que impiden la regeneración';
  END IF;

  -- 4. Eliminar semanas previas del plan (dentro de la misma transacción)
  DELETE FROM public.monthly_plan_weeks
  WHERE plan_id = p_plan_id AND user_id = v_user_id;

  -- 5. Insertar nuevas semanas del mapa propuesto
  IF p_weeks IS NOT NULL AND jsonb_array_length(p_weeks) > 0 THEN
    FOR v_week IN SELECT * FROM jsonb_array_elements(p_weeks)
    LOOP
      INSERT INTO public.monthly_plan_weeks (
        plan_id,
        user_id,
        week_number,
        week_label,
        status,
        proposed_objectives,
        proposed_content,
        proposed_activities
      ) VALUES (
        p_plan_id,
        v_user_id,
        (v_week->>'week_number')::smallint,
        v_week->>'week_label',
        COALESCE(v_week->>'status', 'proposed'),
        v_week->>'proposed_objectives',
        v_week->>'proposed_content',
        v_week->>'proposed_activities'
      );
      v_inserted_count := v_inserted_count + 1;
    END LOOP;
  END IF;

  -- 6. Actualizar estado del plan a map_proposed
  UPDATE public.monthly_plans
  SET status = 'map_proposed',
      updated_at = now()
  WHERE id = p_plan_id AND user_id = v_user_id;

  RETURN jsonb_build_object(
    'ok', true,
    'weeks_count', v_inserted_count
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
