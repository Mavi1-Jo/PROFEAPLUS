-- ============================================================
-- PROFE A+ — STAGE 05/12: REEMPLAZO ATÓMICO DEL MAPA SEMANAL (M06)
-- Transacción atómica DB para regeneración de monthly_plan_weeks
-- ============================================================

create or replace function public.replace_monthly_plan_weeks_atomic(
  p_plan_id uuid,
  p_weeks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_plan record;
  v_locked_count integer;
  v_week jsonb;
  v_inserted_count integer := 0;
begin
  -- 1. Verificar usuario autenticado
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Usuario no autenticado';
  end if;

  -- 2. Bloquear y verificar propiedad del plan objetivo (FOR UPDATE evita carreras/concurrencia)
  select id, user_id, status into v_plan
  from public.monthly_plans
  where id = p_plan_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'NOT_FOUND_OR_FORBIDDEN: Planificación no encontrada o no autorizada';
  end if;

  -- 3. Verificar que no existan semanas en estados no reversibles (approved, generated, in_use, completed)
  select count(*) into v_locked_count
  from public.monthly_plan_weeks
  where plan_id = p_plan_id
    and user_id = v_user_id
    and status in ('approved', 'generated', 'in_use', 'completed');

  if v_locked_count > 0 then
    raise exception 'LOCKED_WEEKS_EXIST: Existen semanas en estado no reversible que impiden la regeneración';
  end if;

  -- 4. Eliminar semanas previas del plan (dentro de la misma transacción)
  delete from public.monthly_plan_weeks
  where plan_id = p_plan_id and user_id = v_user_id;

  -- 5. Insertar nuevas semanas del mapa propuesto
  if p_weeks is not null and jsonb_array_length(p_weeks) > 0 then
    for v_week in select * from jsonb_array_elements(p_weeks)
    loop
      insert into public.monthly_plan_weeks (
        plan_id,
        user_id,
        week_number,
        week_label,
        status,
        proposed_objectives,
        proposed_content,
        proposed_activities
      ) values (
        p_plan_id,
        v_user_id,
        (v_week->>'week_number')::smallint,
        v_week->>'week_label',
        coalesce(v_week->>'status', 'proposed'),
        v_week->>'proposed_objectives',
        v_week->>'proposed_content',
        v_week->>'proposed_activities'
      );
      v_inserted_count := v_inserted_count + 1;
    end loop;
  end if;

  -- 6. Actualizar estado del plan a map_proposed
  update public.monthly_plans
  set status = 'map_proposed',
      updated_at = now()
  where id = p_plan_id and user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'weeks_count', v_inserted_count
  );
exception
  when others then
    raise;
end;
$$;

revoke all on function public.replace_monthly_plan_weeks_atomic(uuid, jsonb) from public;
grant execute on function public.replace_monthly_plan_weeks_atomic(uuid, jsonb) to authenticated;
