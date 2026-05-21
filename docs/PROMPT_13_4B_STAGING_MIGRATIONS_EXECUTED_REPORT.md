# PROMPT 13.4B — Ejecución de migraciones en Staging

**Fecha:** 2026-05-21  
**Rama:** `main`  
**Proyecto STAGING:** `giasausvuiyuygmiriyn`  
**PRODUCCIÓN:** `pajhtlpltxbaobkuxajm` — NO TOCADA  
**Método:** SQL Editor manual (sin CLI, sin `supabase db push`)

---

## Resumen de ejecución

27 migraciones activas aplicadas en 5 grupos. Todos exitosos.  
Verificación posterior: 8/8 checks PASS.

---

## Grupos ejecutados

| Grupo | Archivo | Migraciones | Resultado |
|---|---|---|---|
| 1 — Foundation | `01_GROUP_FOUNDATION.sql` | 1–5 | ✅ Success. No rows returned |
| 2 — Core Product | `02_GROUP_CORE_PRODUCT.sql` | 6–10 | ✅ Success. No rows returned |
| 3 — Evaluations Tracking | `03_GROUP_EVALUATIONS_TRACKING.sql` | 11–15 | ✅ Success. No rows returned |
| 4 — Content Support | `04_GROUP_CONTENT_SUPPORT.sql` | 16–21 | ✅ Success. No rows returned |
| 5 — Admin/Nav/Credits | `05_GROUP_ADMIN_NAV_CREDITS.sql` | 22–27 | ✅ Success. No rows returned |

---

## Detalle de migraciones por grupo

### Grupo 1 — Foundation (migraciones 1–5)
- `20260420000000_initial_schema.sql` — `profiles`, `subscriptions`, `usage_events`, `courses`, `students`
- `20260422000000_style_profiles.sql` — `style_profiles`, `style_samples` (legacy, se dropea en migración 22)
- `20260423000000_documents_rubrics.sql` — `documents`, `rubrics`, `assessments` (legacy, se dropean en migración 22)
- `20260425000000_student_memories.sql` — `student_memories`
- `20260427000000_handle_new_user.sql` — trigger `on_auth_user_created`, function `handle_new_user`

### Grupo 2 — Core Product (migraciones 6–10)
- `20260428000000_messages.sql` — tabla `messages` con RLS
- `20260428100000_fix_usage_events_policy.sql` — corrige política INSERT `usage_events`, fix `search_path` en `handle_new_user`
- `20260428000000_pseudonymize_students.sql` — pseudonimización de alumnos (Ley 21.719 Chile)
- `20260430000000_evaluations.sql` — `evaluations`, `evaluation_students`, `assessment_submissions`, `gradebook_entries`

### Grupo 3 — Evaluations Tracking (migraciones 11–15)
- `20260501180000_alert_engine.sql` — `system_events`, `alerts` con RLS
- `20260501210000_teacher_tasks.sql` — `teacher_tasks` con RLS
- `20260501220000_messages_links.sql` — columnas link en `messages`: `alert_id`, `teacher_task_id`, `source_type`, `draft_status`
- `20260501230000_weekly_summaries.sql` — `weekly_summaries` con RLS
- `20260501231000_weekly_summaries_alignment.sql` — columnas adicionales en `weekly_summaries`

### Grupo 4 — Content Support (migraciones 16–21)
- `20260503000000_question_bank_resources.sql` — **`public.set_updated_at()` CRÍTICO** + `question_bank_items`, `teaching_resources`, `reinforcement_suggestions`, `quality_checks`
- `20260504000000_institutional_documents.sql` — `institutional_documents` con RLS
- `20260505000000_admin_users.sql` — `admin_users`, function `is_current_user_admin()`
- `20260506000000_user_navigation_preferences.sql` — `user_navigation_preferences` con RLS
- `20260507000000_quality_checks_expires_at.sql` — columna `expires_at` en `quality_checks`

### Grupo 5 — Admin/Nav/Credits (migraciones 22–27)
- `20260508000000_drop_legacy_tables.sql` — drop de `style_samples`, `assessments`, `documents`, `rubrics` (previa verificación de 0 filas; FK `evaluations.rubric_id` dropeado explícitamente)
- `20260508100000_monthly_usage_summaries.sql` — `monthly_usage_summaries`, funciones de agregación
- `20260510000000_subscriptions_mp_columns.sql` — columnas MP en `subscriptions`: `provider`, `mp_preapproval_id`, `mp_status`, `mp_plan`, `mp_payer_id`, `mp_metadata`
- `20260515000000_ai_credits_system.sql` — 8 tablas de créditos IA con RLS + seeds (21 operaciones, 3 productos de recarga)
- `20260518001000_ai_credits_engine_functions.sql` — 8 RPCs `security definer`

---

## Verificación (06_VERIFY_STAGING.sql)

Ejecutada tras completar los 5 grupos.

| # | Verificación | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| 1 | Tablas con 0 filas | Todas 0 | credit_wallets/lots/ledger/grants/profiles = 0 | ✅ |
| 2 | Tablas legacy eliminadas | 0 filas | 0 filas (style_samples, assessments, documents, rubrics ausentes) | ✅ |
| 3 | Productos de recarga | 3 productos | recharge_1000_90d/3000/6000 con precios correctos | ✅ |
| 4 | Catálogo IA | 21 operaciones | 21 | ✅ |
| 5 | profea_plan_monthly_credits | free=0, aula=2000, avanza=6000, potencia=15000, admin=999999 | Idéntico | ✅ |
| 6 | RLS activo | 8 tablas true | Todas true | ✅ |
| 7 | Funciones presentes | 11 funciones | 11 (set_updated_at INVOKER, resto DEFINER) | ✅ |
| 8 | Columnas MP subscriptions | 6 columnas | mp_metadata, mp_payer_id, mp_plan, mp_preapproval_id, mp_status, provider | ✅ |

### Detalle consulta 5 — profea_plan_monthly_credits

| plan_type | creditos_mes |
|---|---|
| free | 0 |
| aula | 2000 |
| avanza | 6000 |
| potencia | 15000 |
| admin | 999999 |

### Detalle consulta 6 — RLS

| tablename | rls_activo |
|---|---|
| ai_operation_catalog | true |
| credit_ledger | true |
| credit_lots | true |
| credit_recharge_products | true |
| credit_recharge_purchases | true |
| credit_reservations | true |
| credit_wallets | true |
| monthly_credit_grants | true |

### Detalle consulta 7 — Funciones

| routine_name | routine_type | security_type |
|---|---|---|
| handle_new_user | FUNCTION | DEFINER |
| is_current_user_admin | FUNCTION | DEFINER |
| profea_apply_credit_recharge | FUNCTION | DEFINER |
| profea_commit_credits | FUNCTION | DEFINER |
| profea_ensure_credit_wallet | FUNCTION | DEFINER |
| profea_get_credit_balance | FUNCTION | DEFINER |
| profea_grant_monthly_credits | FUNCTION | DEFINER |
| profea_plan_monthly_credits | FUNCTION | DEFINER |
| profea_refund_credits | FUNCTION | DEFINER |
| profea_reserve_credits | FUNCTION | DEFINER |
| set_updated_at | FUNCTION | INVOKER |

**Nota:** `set_updated_at` es `INVOKER` por diseño — es una función trigger que corre con permisos del usuario que ejecuta la operación (correcto para timestamps). Las 8 RPCs de créditos son `DEFINER` para bypasear RLS vía `service_role`.

### Detalle consulta 3 — Productos de recarga

| code | credits | price_clp | expires_after_days | active |
|---|---|---|---|---|
| recharge_1000_90d | 1000 | 4990 | 90 | true |
| recharge_3000_90d | 3000 | 11990 | 90 | true |
| recharge_6000_90d | 6000 | 19990 | 90 | true |

---

## Estado final STAGING

| Ítem | Estado |
|---|---|
| 27 migraciones aplicadas | ✅ |
| 0 errores SQL | ✅ |
| Tablas de créditos con RLS | ✅ |
| 8 RPCs creadas | ✅ |
| 21 operaciones IA en catálogo | ✅ |
| 3 productos de recarga | ✅ |
| Tablas legacy eliminadas | ✅ |
| profea_plan_monthly_credits correcta | ✅ |
| set_updated_at disponible | ✅ |
| Producción intacta | ✅ |

**STAGING listo para activación de flags y pruebas funcionales.**

---

## Próximos pasos para activación en STAGING

1. Configurar en Vercel (entorno Preview/Staging):
   - `AI_CREDITS_UI_ENABLED=true`
   - `AI_CREDITS_ENFORCEMENT_ENABLED=true`
   - `CRON_SECRET=<valor-seguro>`
2. Seguir runbook: `docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md`
3. Ejecutar QA checklist: `docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md`
4. Rollback de emergencia (solo flags): `docs/staging-ai-credits-manual-execution/07_ROLLBACK_FLAGS_ONLY.md`

---

*Migraciones aplicadas manualmente vía SQL Editor. Sin CLI. Sin `supabase db push`. Producción no tocada.*
