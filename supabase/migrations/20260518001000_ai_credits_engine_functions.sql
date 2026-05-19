-- ============================================================
-- PROMPT 3 — Motor server-side Créditos IA Profe A+
-- Fecha: 2026-05-19
-- Funciones RPC security definer — solo service_role puede ejecutar.
-- No modifica tablas existentes. No hace push remoto.
-- ============================================================

-- ============================================================
-- HELPER: profea_plan_monthly_credits
-- ============================================================

create or replace function public.profea_plan_monthly_credits(
  p_plan_type text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits integer;
begin
  if p_plan_type = 'free'     then v_credits := 0;
  elsif p_plan_type = 'aula'     then v_credits := 2000;
  elsif p_plan_type = 'avanza'   then v_credits := 6000;
  elsif p_plan_type = 'potencia' then v_credits := 15000;
  elsif p_plan_type = 'admin'    then v_credits := 999999; -- solo uso interno QA
  elsif p_plan_type = 'demo'     then v_credits := 0;
  else
    raise exception 'INVALID_PLAN_TYPE: plan type % is not recognized', p_plan_type;
  end if;
  return v_credits;
end;
$$;

revoke all on function public.profea_plan_monthly_credits(text) from public, anon, authenticated;
grant execute on function public.profea_plan_monthly_credits(text) to service_role;

-- ============================================================
-- UTILITY: profea_ensure_credit_wallet
-- Crea wallet si no existe. Retorna su id.
-- No cambia balance. No crea lotes. No hace ledger.
-- ============================================================

create or replace function public.profea_ensure_credit_wallet(
  p_user_id  uuid,
  p_plan_type text default 'free'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet_id uuid;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;

  -- Crear solo si no existe; plan_type lo actualiza profea_grant_monthly_credits
  insert into credit_wallets (user_id, plan_type, monthly_grant)
  values (p_user_id, p_plan_type, profea_plan_monthly_credits(p_plan_type))
  on conflict (user_id) do nothing;

  select id into v_wallet_id
  from credit_wallets
  where user_id = p_user_id;

  return v_wallet_id;
end;
$$;

revoke all on function public.profea_ensure_credit_wallet(uuid, text) from public, anon, authenticated;
grant execute on function public.profea_ensure_credit_wallet(uuid, text) to service_role;

-- ============================================================
-- OPERATION: profea_grant_monthly_credits
-- Otorga créditos mensuales según plan.
-- Cierra lotes mensuales anteriores. Idempotente.
-- ============================================================

create or replace function public.profea_grant_monthly_credits(
  p_user_id        uuid,
  p_plan_type      text,
  p_period_start   timestamptz,
  p_period_end     timestamptz,
  p_source         text    default 'plan_renewal',
  p_idempotency_key text   default null,
  p_metadata       jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits         integer;
  v_period_year     integer;
  v_period_month    integer;
  v_wallet_id       uuid;
  v_wallet_balance  integer;
  v_lot_id          uuid;
  v_grant_id        uuid;
  v_expired_credits integer := 0;
begin
  -- Validaciones
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_period_start is null or p_period_end is null then
    raise exception 'INVALID_INPUT: period_start and period_end are required';
  end if;

  v_credits      := profea_plan_monthly_credits(p_plan_type);
  v_period_year  := extract(year  from p_period_start)::integer;
  v_period_month := extract(month from p_period_start)::integer;

  -- Asegurar wallet
  perform profea_ensure_credit_wallet(p_user_id, p_plan_type);

  -- Lock wallet
  select id, balance into v_wallet_id, v_wallet_balance
  from credit_wallets
  where user_id = p_user_id
  for update;

  -- Idempotencia: insertar en monthly_credit_grants con ON CONFLICT DO NOTHING
  insert into monthly_credit_grants (
    user_id, plan_type, credits_granted,
    period_year, period_month, period_start, period_end,
    source, metadata
  )
  values (
    p_user_id, p_plan_type, v_credits,
    v_period_year, v_period_month, p_period_start, p_period_end,
    p_source, p_metadata
  )
  on conflict (user_id, period_year, period_month) do nothing
  returning id into v_grant_id;

  if v_grant_id is null then
    -- Ya fue otorgado este período
    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'credits_granted', 0,
      'balance_after',  v_wallet_balance,
      'lot_id',         null,
      'plan_type',      p_plan_type
    );
  end if;

  -- Cerrar lotes mensuales anteriores que ya vencieron
  select coalesce(sum(credits_remaining), 0) into v_expired_credits
  from credit_lots
  where user_id = p_user_id
    and source_type = 'monthly_plan'
    and status = 'active'
    and (period_end is null or period_end < p_period_start);

  if v_expired_credits > 0 then
    update credit_lots
    set credits_remaining = 0,
        status = 'expired',
        updated_at = now()
    where user_id = p_user_id
      and source_type = 'monthly_plan'
      and status = 'active'
      and (period_end is null or period_end < p_period_start);

    -- Ledger: registrar expiración
    insert into credit_ledger (
      user_id, type, amount, balance_after,
      plan_type, source, metadata
    ) values (
      p_user_id, 'expire', -v_expired_credits,
      v_wallet_balance - v_expired_credits,
      p_plan_type, 'period_rollover', p_metadata
    );

    -- Restar del wallet
    update credit_wallets
    set balance    = greatest(0, balance - v_expired_credits),
        updated_at = now()
    where id = v_wallet_id;

    v_wallet_balance := greatest(0, v_wallet_balance - v_expired_credits);
  end if;

  -- Si plan free no otorga créditos, actualizar wallet y terminar
  if v_credits = 0 then
    update credit_wallets
    set plan_type             = p_plan_type,
        monthly_grant         = 0,
        period_start          = p_period_start,
        period_end            = p_period_end,
        last_monthly_grant_at = now(),
        updated_at            = now()
    where id = v_wallet_id;

    -- Actualizar grant con lot_id = null
    update monthly_credit_grants set lot_id = null where id = v_grant_id;

    return jsonb_build_object(
      'ok',             true,
      'idempotent',     false,
      'credits_granted', 0,
      'balance_after',  v_wallet_balance,
      'lot_id',         null,
      'plan_type',      p_plan_type
    );
  end if;

  -- Crear lote mensual
  insert into credit_lots (
    user_id, source_type, source_id,
    credits_granted, credits_remaining,
    plan_type, period_start, period_end, expires_at
  ) values (
    p_user_id, 'monthly_plan',
    'monthly:' || p_plan_type || ':' || v_period_year || ':' || v_period_month,
    v_credits, v_credits,
    p_plan_type, p_period_start, p_period_end, p_period_end
  )
  returning id into v_lot_id;

  -- Ledger: registrar otorgamiento
  insert into credit_ledger (
    user_id, lot_id, type, amount, balance_after,
    plan_type, source, source_id,
    idempotency_key, expires_at, metadata
  ) values (
    p_user_id, v_lot_id, 'grant_monthly',
    v_credits, v_wallet_balance + v_credits,
    p_plan_type, p_source,
    'monthly:' || v_period_year || ':' || v_period_month,
    coalesce(p_idempotency_key, 'monthly:' || p_user_id || ':' || v_period_year || ':' || v_period_month),
    p_period_end, p_metadata
  );

  -- Actualizar wallet
  update credit_wallets
  set balance               = balance + v_credits,
      plan_type             = p_plan_type,
      monthly_grant         = v_credits,
      period_start          = p_period_start,
      period_end            = p_period_end,
      last_monthly_grant_at = now(),
      updated_at            = now()
  where id = v_wallet_id;

  -- Enlazar grant con lot
  update monthly_credit_grants set lot_id = v_lot_id where id = v_grant_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'credits_granted', v_credits,
    'balance_after',  v_wallet_balance + v_credits,
    'lot_id',         v_lot_id,
    'plan_type',      p_plan_type
  );
end;
$$;

revoke all on function public.profea_grant_monthly_credits(uuid,text,timestamptz,timestamptz,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_grant_monthly_credits(uuid,text,timestamptz,timestamptz,text,text,jsonb) to service_role;

-- ============================================================
-- OPERATION: profea_apply_credit_recharge
-- Aplica recarga one-shot tras pago aprobado. Idempotente por payment_id.
-- ============================================================

create or replace function public.profea_apply_credit_recharge(
  p_user_id      uuid,
  p_product_code text,
  p_payment_id   text,
  p_metadata     jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product       record;
  v_wallet_id     uuid;
  v_wallet_balance integer;
  v_lot_id        uuid;
  v_purchase_id   uuid;
  v_expires_at    timestamptz;
  v_idempotency   text;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_payment_id is null or trim(p_payment_id) = '' then
    raise exception 'INVALID_INPUT: payment_id is required for recharges';
  end if;

  -- Obtener producto activo
  select * into v_product
  from credit_recharge_products
  where code = p_product_code and active = true;

  if not found then
    raise exception 'RECHARGE_PRODUCT_NOT_FOUND: product % not found or inactive', p_product_code;
  end if;

  v_idempotency := 'recharge:' || p_payment_id;
  v_expires_at  := now() + (v_product.expires_after_days || ' days')::interval;

  -- Idempotencia: verificar si payment_id ya fue procesado
  if exists (
    select 1 from credit_recharge_purchases
    where payment_id = p_payment_id and status = 'approved'
  ) then
    select cw.id, cw.balance into v_wallet_id, v_wallet_balance
    from credit_wallets cw where cw.user_id = p_user_id;

    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'credits_granted', v_product.credits,
      'balance_after',  coalesce(v_wallet_balance, 0),
      'expires_at',     v_expires_at,
      'lot_id',         null
    );
  end if;

  -- Asegurar wallet y lockear
  perform profea_ensure_credit_wallet(p_user_id, 'free');

  select id, balance into v_wallet_id, v_wallet_balance
  from credit_wallets
  where user_id = p_user_id
  for update;

  -- Crear lote de recarga
  insert into credit_lots (
    user_id, source_type, source_id,
    credits_granted, credits_remaining,
    expires_at
  ) values (
    p_user_id, 'recharge', p_payment_id,
    v_product.credits, v_product.credits,
    v_expires_at
  )
  returning id into v_lot_id;

  -- Registrar compra aprobada
  insert into credit_recharge_purchases (
    user_id, product_id, credits_granted,
    price_paid_clp, payment_provider, payment_id,
    status, lot_id, metadata, approved_at
  ) values (
    p_user_id, v_product.id, v_product.credits,
    v_product.price_clp, 'mercadopago', p_payment_id,
    'approved', v_lot_id, p_metadata, now()
  )
  returning id into v_purchase_id;

  -- Ledger: registrar grant de recarga
  insert into credit_ledger (
    user_id, lot_id, type, amount, balance_after,
    source, source_id, idempotency_key, expires_at, metadata
  ) values (
    p_user_id, v_lot_id, 'grant_recharge',
    v_product.credits, v_wallet_balance + v_product.credits,
    'mercadopago', p_payment_id,
    v_idempotency, v_expires_at, p_metadata
  );

  -- Actualizar wallet balance
  update credit_wallets
  set balance    = balance + v_product.credits,
      updated_at = now()
  where id = v_wallet_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'credits_granted', v_product.credits,
    'balance_after',  v_wallet_balance + v_product.credits,
    'expires_at',     v_expires_at,
    'lot_id',         v_lot_id
  );
end;
$$;

revoke all on function public.profea_apply_credit_recharge(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_apply_credit_recharge(uuid,text,text,jsonb) to service_role;

-- ============================================================
-- OPERATION: profea_reserve_credits
-- Reserva créditos antes de invocar IA.
-- FIFO: consume primero los lotes que vencen antes.
-- ============================================================

create or replace function public.profea_reserve_credits(
  p_user_id           uuid,
  p_operation_type    text,
  p_estimated_credits integer,
  p_mode              text    default 'standard',
  p_idempotency_key   text    default null,
  p_metadata          jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet_id      uuid;
  v_wallet_balance integer;
  v_wallet_plan    text;
  v_reservation_id uuid;
  v_lot_row        record;
  v_credits_needed integer;
  v_from_lot       integer;
  v_credits_taken  integer := 0;
  v_lots_used      integer := 0;
  v_existing_res   record;
begin
  -- Validaciones
  if p_user_id is null then
    raise exception 'INVALID_INPUT: user_id cannot be null';
  end if;
  if p_estimated_credits <= 0 then
    raise exception 'INVALID_INPUT: estimated_credits must be positive';
  end if;
  if p_mode not in ('ahorro','standard','completo','presentacion','presentacion_imagenes') then
    raise exception 'INVALID_MODE: mode % is not valid', p_mode;
  end if;

  -- Validar operación activa
  if not exists (
    select 1 from ai_operation_catalog
    where operation_type = p_operation_type and active = true
  ) then
    raise exception 'INVALID_OPERATION_TYPE: % not found or inactive', p_operation_type;
  end if;

  -- Idempotencia: si ya existe reserva con esta key, retornar la existente
  if p_idempotency_key is not null then
    select * into v_existing_res
    from credit_reservations
    where idempotency_key = p_idempotency_key
    limit 1;

    if found then
      select balance into v_wallet_balance
      from credit_wallets where user_id = p_user_id;
      return jsonb_build_object(
        'ok',               true,
        'idempotent',       true,
        'reservation_id',   v_existing_res.id,
        'estimated_credits', p_estimated_credits,
        'balance_after',    coalesce(v_wallet_balance, 0),
        'expires_at',       v_existing_res.expires_at,
        'lots_used',        0
      );
    end if;
  end if;

  -- Asegurar wallet y lockear
  perform profea_ensure_credit_wallet(p_user_id, 'free');

  select id, balance, plan_type into v_wallet_id, v_wallet_balance, v_wallet_plan
  from credit_wallets
  where user_id = p_user_id
  for update;

  -- Verificar saldo
  if v_wallet_balance < p_estimated_credits then
    raise exception 'INSUFFICIENT_CREDITS: balance % < needed %', v_wallet_balance, p_estimated_credits;
  end if;

  -- Crear reserva en estado pending
  insert into credit_reservations (
    user_id, operation_type, estimated_credits,
    status, mode, idempotency_key, metadata
  ) values (
    p_user_id, p_operation_type, p_estimated_credits,
    'pending', p_mode, p_idempotency_key, p_metadata
  )
  returning id into v_reservation_id;

  -- FIFO: consumir de lotes activos por vencimiento más próximo
  v_credits_needed := p_estimated_credits;

  for v_lot_row in
    select id, credits_remaining
    from credit_lots
    where user_id = p_user_id
      and status = 'active'
      and credits_remaining > 0
      and (expires_at is null or expires_at > now())
    order by expires_at asc nulls last, created_at asc
    for update
  loop
    exit when v_credits_needed <= 0;

    v_from_lot       := least(v_credits_needed, v_lot_row.credits_remaining);
    v_credits_needed := v_credits_needed - v_from_lot;
    v_credits_taken  := v_credits_taken  + v_from_lot;
    v_lots_used      := v_lots_used + 1;

    -- Actualizar lote
    update credit_lots
    set credits_remaining = credits_remaining - v_from_lot,
        status = case
          when credits_remaining - v_from_lot = 0 then 'consumed'
          else 'active'
        end,
        updated_at = now()
    where id = v_lot_row.id;

    -- Ledger por cada lote afectado
    insert into credit_ledger (
      user_id, lot_id, reservation_id,
      type, amount,
      operation_type, plan_type, source,
      metadata
    ) values (
      p_user_id, v_lot_row.id, v_reservation_id,
      'reserve', -v_from_lot,
      p_operation_type, v_wallet_plan, 'reservation',
      p_metadata
    );
  end loop;

  -- Verificar consistencia
  if v_credits_taken < p_estimated_credits then
    raise exception 'CREDIT_LOTS_INCONSISTENT: wallet had % but lots provided only %',
      v_wallet_balance, v_credits_taken;
  end if;

  -- Actualizar saldo del wallet
  update credit_wallets
  set balance    = balance - p_estimated_credits,
      updated_at = now()
  where id = v_wallet_id;

  return jsonb_build_object(
    'ok',               true,
    'idempotent',       false,
    'reservation_id',   v_reservation_id,
    'estimated_credits', p_estimated_credits,
    'balance_after',    v_wallet_balance - p_estimated_credits,
    'expires_at',       now() + interval '15 minutes',
    'lots_used',        v_lots_used
  );
end;
$$;

revoke all on function public.profea_reserve_credits(uuid,text,integer,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_reserve_credits(uuid,text,integer,text,text,jsonb) to service_role;

-- ============================================================
-- OPERATION: profea_commit_credits
-- Confirma reserva tras éxito de IA.
-- Si final < estimado, reembolsa diferencia a lotes originales.
-- ============================================================

create or replace function public.profea_commit_credits(
  p_reservation_id uuid,
  p_final_credits  integer default null,
  p_metadata       jsonb   default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res           record;
  v_effective     integer;
  v_refund        integer;
  v_wallet_id     uuid;
  v_balance       integer;
  v_wallet_plan   text;
  v_remaining_ref integer;
  v_ledger_row    record;
  v_refund_lot    integer;
  v_lot_not_expired boolean;
begin
  -- Lock reserva
  select * into v_res
  from credit_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND: %', p_reservation_id;
  end if;

  -- Idempotencia: ya confirmada
  if v_res.status = 'committed' then
    select balance into v_balance from credit_wallets where user_id = v_res.user_id;
    return jsonb_build_object(
      'ok',               true,
      'idempotent',       true,
      'reservation_id',   p_reservation_id,
      'estimated_credits', v_res.estimated_credits,
      'final_credits',    v_res.final_credits,
      'refunded',         0,
      'balance_after',    v_balance
    );
  end if;

  if v_res.status != 'pending' then
    raise exception 'RESERVATION_NOT_PENDING: cannot commit reservation with status %', v_res.status;
  end if;

  -- Determinar créditos finales (capear a estimado — no cobrar más)
  v_effective := coalesce(p_final_credits, v_res.estimated_credits);
  if v_effective < 0 then
    raise exception 'INVALID_INPUT: final_credits cannot be negative';
  end if;
  v_effective := least(v_effective, v_res.estimated_credits);
  v_refund    := v_res.estimated_credits - v_effective;

  -- Lock wallet
  select id, balance, plan_type into v_wallet_id, v_balance, v_wallet_plan
  from credit_wallets
  where user_id = v_res.user_id
  for update;

  -- Reembolsar diferencia a lotes originales (en orden inverso al consumo)
  if v_refund > 0 then
    v_remaining_ref := v_refund;

    for v_ledger_row in
      select l.lot_id, (-l.amount) as debited
      from credit_ledger l
      where l.reservation_id = p_reservation_id
        and l.type = 'reserve'
        and l.lot_id is not null
      order by l.created_at desc
    loop
      exit when v_remaining_ref <= 0;

      v_refund_lot    := least(v_remaining_ref, v_ledger_row.debited);
      v_remaining_ref := v_remaining_ref - v_refund_lot;

      -- ¿El lote sigue vigente?
      select (expires_at is null or expires_at > now())
        into v_lot_not_expired
      from credit_lots where id = v_ledger_row.lot_id;

      update credit_lots
      set credits_remaining = least(credits_remaining + v_refund_lot, credits_granted),
          status = case
            when status = 'consumed' and v_lot_not_expired then 'active'
            else status
          end,
          updated_at = now()
      where id = v_ledger_row.lot_id;

      insert into credit_ledger (
        user_id, lot_id, reservation_id,
        type, amount, operation_type, plan_type, source, metadata
      ) values (
        v_res.user_id, v_ledger_row.lot_id, p_reservation_id,
        'refund', v_refund_lot,
        v_res.operation_type, v_wallet_plan, 'commit_adjustment', p_metadata
      );
    end loop;

    -- Devolver al wallet
    update credit_wallets
    set balance    = balance + v_refund,
        updated_at = now()
    where id = v_wallet_id;

    v_balance := v_balance + v_refund;
  end if;

  -- Ledger: marcador de commit (amount=0, representa operación completada)
  insert into credit_ledger (
    user_id, reservation_id,
    type, amount, balance_after,
    operation_type, plan_type, metadata
  ) values (
    v_res.user_id, p_reservation_id,
    'commit', 0, v_balance,
    v_res.operation_type, v_wallet_plan,
    p_metadata || jsonb_build_object(
      'estimated', v_res.estimated_credits,
      'final',     v_effective,
      'refunded',  v_refund
    )
  );

  -- Actualizar reserva
  update credit_reservations
  set status       = 'committed',
      final_credits = v_effective,
      resolved_at  = now(),
      metadata     = metadata || p_metadata
  where id = p_reservation_id;

  return jsonb_build_object(
    'ok',               true,
    'idempotent',       false,
    'reservation_id',   p_reservation_id,
    'estimated_credits', v_res.estimated_credits,
    'final_credits',    v_effective,
    'refunded',         v_refund,
    'balance_after',    v_balance
  );
end;
$$;

revoke all on function public.profea_commit_credits(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.profea_commit_credits(uuid,integer,jsonb) to service_role;

-- ============================================================
-- OPERATION: profea_refund_credits
-- Reembolsa totalmente una reserva si falla la generación IA.
-- ============================================================

create or replace function public.profea_refund_credits(
  p_reservation_id uuid,
  p_reason         text  default 'generation_failed',
  p_metadata       jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_res             record;
  v_wallet_id       uuid;
  v_balance         integer;
  v_wallet_plan     text;
  v_total_refunded  integer := 0;
  v_ledger_row      record;
  v_lot_not_expired boolean;
begin
  -- Lock reserva
  select * into v_res
  from credit_reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND: %', p_reservation_id;
  end if;

  -- Idempotencia: ya reembolsada
  if v_res.status = 'refunded' then
    select balance into v_balance from credit_wallets where user_id = v_res.user_id;
    return jsonb_build_object(
      'ok',             true,
      'idempotent',     true,
      'reservation_id', p_reservation_id,
      'refunded',       0,
      'balance_after',  v_balance,
      'reason',         p_reason
    );
  end if;

  if v_res.status != 'pending' then
    raise exception 'RESERVATION_NOT_PENDING: cannot refund reservation with status %', v_res.status;
  end if;

  -- Lock wallet
  select id, balance, plan_type into v_wallet_id, v_balance, v_wallet_plan
  from credit_wallets
  where user_id = v_res.user_id
  for update;

  -- Devolver créditos a lotes originales (orden inverso al consumo)
  for v_ledger_row in
    select l.lot_id, (-l.amount) as debited
    from credit_ledger l
    where l.reservation_id = p_reservation_id
      and l.type = 'reserve'
      and l.lot_id is not null
    order by l.created_at desc
  loop
    select (expires_at is null or expires_at > now())
      into v_lot_not_expired
    from credit_lots where id = v_ledger_row.lot_id;

    update credit_lots
    set credits_remaining = least(credits_remaining + v_ledger_row.debited, credits_granted),
        status = case
          when status = 'consumed' and v_lot_not_expired then 'active'
          else status
        end,
        updated_at = now()
    where id = v_ledger_row.lot_id;

    v_total_refunded := v_total_refunded + v_ledger_row.debited;

    insert into credit_ledger (
      user_id, lot_id, reservation_id,
      type, amount, operation_type, plan_type, source, metadata
    ) values (
      v_res.user_id, v_ledger_row.lot_id, p_reservation_id,
      'refund', v_ledger_row.debited,
      v_res.operation_type, v_wallet_plan, p_reason,
      p_metadata || jsonb_build_object('reason', p_reason)
    );
  end loop;

  -- Actualizar wallet
  if v_total_refunded > 0 then
    update credit_wallets
    set balance    = balance + v_total_refunded,
        updated_at = now()
    where id = v_wallet_id;
    v_balance := v_balance + v_total_refunded;
  end if;

  -- Actualizar reserva
  update credit_reservations
  set status        = 'refunded',
      final_credits = 0,
      resolved_at   = now(),
      metadata      = metadata || p_metadata || jsonb_build_object('reason', p_reason)
  where id = p_reservation_id;

  return jsonb_build_object(
    'ok',             true,
    'idempotent',     false,
    'reservation_id', p_reservation_id,
    'refunded',       v_total_refunded,
    'balance_after',  v_balance,
    'reason',         p_reason
  );
end;
$$;

revoke all on function public.profea_refund_credits(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.profea_refund_credits(uuid,text,jsonb) to service_role;

-- ============================================================
-- QUERY: profea_get_credit_balance
-- Devuelve saldo consolidado y lotes activos del usuario.
-- ============================================================

create or replace function public.profea_get_credit_balance(
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet          record;
  v_monthly_used    integer;
  v_monthly_remain  integer;
  v_active_lots     jsonb;
begin
  select * into v_wallet
  from credit_wallets
  where user_id = p_user_id;

  if not found then
    return jsonb_build_object(
      'balance',          0,
      'plan_type',        'free',
      'monthly_grant',    0,
      'period_start',     null,
      'period_end',       null,
      'used_this_period', 0,
      'active_lots',      '[]'::jsonb
    );
  end if;

  -- Créditos mensuales restantes en el lote activo del período
  select coalesce(sum(credits_remaining), 0) into v_monthly_remain
  from credit_lots
  where user_id = p_user_id
    and source_type = 'monthly_plan'
    and status = 'active'
    and (period_start = v_wallet.period_start or period_start is null);

  v_monthly_used := greatest(0, v_wallet.monthly_grant - v_monthly_remain);

  -- Lotes activos ordenados por vencimiento
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id',               id,
      'source_type',      source_type,
      'credits_remaining', credits_remaining,
      'expires_at',       expires_at
    ) order by expires_at asc nulls last
  ), '[]'::jsonb) into v_active_lots
  from credit_lots
  where user_id = p_user_id
    and status = 'active'
    and credits_remaining > 0
    and (expires_at is null or expires_at > now());

  return jsonb_build_object(
    'balance',          v_wallet.balance,
    'plan_type',        v_wallet.plan_type,
    'monthly_grant',    v_wallet.monthly_grant,
    'period_start',     v_wallet.period_start,
    'period_end',       v_wallet.period_end,
    'used_this_period', v_monthly_used,
    'active_lots',      v_active_lots
  );
end;
$$;

revoke all on function public.profea_get_credit_balance(uuid) from public, anon, authenticated;
grant execute on function public.profea_get_credit_balance(uuid) to service_role;
