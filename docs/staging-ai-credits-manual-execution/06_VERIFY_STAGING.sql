-- ============================================================
-- VERIFICACIÓN DE STAGING — Solo lectura, sin modificaciones
-- Proyecto STAGING: giasausvuiyuygmiriyn
-- PRODUCCIÓN PROHIBIDA: pajhtlpltxbaobkuxajm
-- Ejecutar DESPUÉS de haber aplicado los 5 grupos de migraciones
-- ============================================================

-- ============================================================
-- 1. VERIFICAR TABLAS CLAVE — deben existir y tener 0 filas
-- ============================================================

select 'profiles'                   as tabla, count(*) as filas from public.profiles
union all
select 'subscriptions',               count(*) from public.subscriptions
union all
select 'usage_events',                count(*) from public.usage_events
union all
select 'courses',                     count(*) from public.courses
union all
select 'students',                    count(*) from public.students
union all
select 'messages',                    count(*) from public.messages
union all
select 'evaluations',                 count(*) from public.evaluations
union all
select 'evaluation_students',         count(*) from public.evaluation_students
union all
select 'assessment_submissions',      count(*) from public.assessment_submissions
union all
select 'gradebook_entries',           count(*) from public.gradebook_entries
union all
select 'alerts',                      count(*) from public.alerts
union all
select 'teacher_tasks',               count(*) from public.teacher_tasks
union all
select 'weekly_summaries',            count(*) from public.weekly_summaries
union all
select 'question_bank_items',         count(*) from public.question_bank_items
union all
select 'teaching_resources',          count(*) from public.teaching_resources
union all
select 'reinforcement_suggestions',   count(*) from public.reinforcement_suggestions
union all
select 'quality_checks',              count(*) from public.quality_checks
union all
select 'institutional_documents',     count(*) from public.institutional_documents
union all
select 'admin_users',                 count(*) from public.admin_users
union all
select 'user_navigation_preferences', count(*) from public.user_navigation_preferences
union all
select 'monthly_usage_summaries',     count(*) from public.monthly_usage_summaries
union all
select 'credit_wallets',              count(*) from public.credit_wallets
union all
select 'credit_lots',                 count(*) from public.credit_lots
union all
select 'credit_ledger',               count(*) from public.credit_ledger
union all
select 'credit_reservations',         count(*) from public.credit_reservations
union all
select 'monthly_credit_grants',       count(*) from public.monthly_credit_grants
order by tabla;

-- ============================================================
-- 2. VERIFICAR TABLAS LEGACY DROPEADAS — deben NO existir
-- ============================================================

select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('style_samples', 'assessments', 'documents', 'rubrics');
-- Resultado esperado: 0 filas (todas dropeadas en migración 22)

-- ============================================================
-- 3. VERIFICAR PRODUCTOS DE RECARGA — columnas reales
-- ============================================================

select
  code,
  credits,
  price_clp,
  expires_after_days,
  active
from public.credit_recharge_products
order by credits asc;
-- Resultado esperado:
-- recharge_1000_90d | 1000 | 4990  | 90 | true
-- recharge_3000_90d | 3000 | 11990 | 90 | true
-- recharge_6000_90d | 6000 | 19990 | 90 | true

-- ============================================================
-- 4. VERIFICAR CATÁLOGO DE OPERACIONES IA — 21 operaciones
-- ============================================================

select count(*) as total_operaciones
from public.ai_operation_catalog
where active = true;
-- Resultado esperado: 21

select
  operation_type,
  module,
  credits_estimate,
  model_tier
from public.ai_operation_catalog
where active = true
order by module, credits_estimate;

-- ============================================================
-- 5. VERIFICAR RPC profea_plan_monthly_credits — valores oficiales
-- ============================================================

select
  'free'     as plan_type, public.profea_plan_monthly_credits('free')     as creditos_mes
union all
select 'aula',     public.profea_plan_monthly_credits('aula')
union all
select 'avanza',   public.profea_plan_monthly_credits('avanza')
union all
select 'potencia', public.profea_plan_monthly_credits('potencia')
union all
select 'admin',    public.profea_plan_monthly_credits('admin');
-- Resultado esperado:
-- free     | 0
-- aula     | 2000
-- avanza   | 6000
-- potencia | 15000
-- admin    | 999999

-- ============================================================
-- 6. VERIFICAR RLS ACTIVO en tablas de créditos
-- ============================================================

select
  tablename,
  rowsecurity as rls_activo
from pg_tables
where schemaname = 'public'
  and tablename in (
    'credit_wallets',
    'credit_lots',
    'credit_ledger',
    'credit_reservations',
    'ai_operation_catalog',
    'credit_recharge_products',
    'credit_recharge_purchases',
    'monthly_credit_grants'
  )
order by tablename;
-- Resultado esperado: rls_activo = true para todas

-- ============================================================
-- 7. VERIFICAR FUNCIÓN set_updated_at() EXISTE
-- ============================================================

select
  routine_name,
  routine_type,
  security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'set_updated_at',
    'handle_new_user',
    'is_current_user_admin',
    'profea_plan_monthly_credits',
    'profea_ensure_credit_wallet',
    'profea_grant_monthly_credits',
    'profea_apply_credit_recharge',
    'profea_reserve_credits',
    'profea_commit_credits',
    'profea_refund_credits',
    'profea_get_credit_balance'
  )
order by routine_name;
-- Resultado esperado: 11 funciones listadas

-- ============================================================
-- 8. VERIFICAR COLUMNAS DE subscriptions — MP tracking
-- ============================================================

select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'subscriptions'
  and column_name in (
    'provider',
    'mp_preapproval_id',
    'mp_status',
    'mp_plan',
    'mp_payer_id',
    'mp_metadata'
  )
order by column_name;
-- Resultado esperado: 6 columnas

-- ============================================================
-- FIN VERIFICACIÓN
-- Si todos los resultados son los esperados: ✅ Staging listo
-- Reportar cualquier discrepancia antes de continuar
-- ============================================================
