> ⚠️ **HISTÓRICO / OBSOLETO (HISTORICAL / OBSOLETE)**
> Este documento es histórico y se conserva únicamente para fines de trazabilidad y auditoría.
> **Los Créditos IA están permanentemente deshabilitados en Profe A+.**
> NO reactivar flags (`AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED`), recargas, billeteras ni saldo visible.
> El modelo económico canónico y vigente es **Fair Use / Controles Server-Side** (Gratis + Profe A+ USD 22/mes).

---

# Profe A+ — Runbook Activación Staging Créditos IA

**Fecha:** 2026-05-20
**Estado:** Pendiente ejecución en staging
**Prerequisito:** QA local aprobado — `node scripts/qa-ai-credits-readiness.mjs` → 88/88 PASS

> ⚠️ **PRODUCCIÓN NO SE TOCA EN ESTE RUNBOOK.**
> Todo lo descrito aquí aplica exclusivamente a un entorno staging/sandbox independiente.
> No usar credenciales MercadoPago de producción durante estas pruebas.
> No activar `AI_CREDITS_ENFORCEMENT_ENABLED` en producción hasta completar staging.

---

## 1. Objetivo

Validar el sistema de Créditos IA en un entorno staging controlado antes de activar cualquier flag en producción. El sistema usa doble feature flag para control granular:

| Flag | Default | Efecto |
|---|---|---|
| `AI_CREDITS_UI_ENABLED` | `false` | Muestra barra de créditos, historial y recargas en UI |
| `AI_CREDITS_ENFORCEMENT_ENABLED` | `false` | Activa cobro real de créditos por operación IA |

Ambas están apagadas en producción hasta completar este runbook.

---

## 2. Precondiciones

Antes de empezar, verificar:

- [ ] QA local aprobado: `node scripts/qa-ai-credits-readiness.mjs` → 88/88 PASS
- [ ] Build local OK: `npm run build`
- [ ] Supabase staging creado (proyecto separado al de producción)
- [ ] Cuenta sandbox MercadoPago disponible (credenciales `TEST-`)
- [ ] Vercel preview / deployment conectado a staging DB

---

## 3. Variables de entorno staging

### Variables requeridas para staging

| Variable | Valor staging | Servidor-only | Notas |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyecto staging | No (pública) | Proyecto Supabase independiente |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key staging | No (pública) | Del proyecto staging |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role staging | **Sí** | Del proyecto staging — nunca exponer |
| `DATABASE_URL` | Transaction Pooler staging | **Sí** | `postgresql://postgres.REF:PWD@...?pgbouncer=true` |
| `MP_ACCESS_TOKEN` | `TEST-xxxx-...` | **Sí** | Token sandbox MP — prefijo TEST obligatorio |
| `MP_WEBHOOK_SECRET` | String aleatorio | **Sí** | Para validación HMAC del webhook |
| `APP_URL` | URL del preview de Vercel | **Sí** | Ej: `https://profeaplus-staging.vercel.app` |
| `AI_CREDITS_UI_ENABLED` | `true` | Sí | Solo en staging |
| `AI_CREDITS_ENFORCEMENT_ENABLED` | `true` | Sí | Solo en staging |
| `CRON_SECRET` | String aleatorio ≥32 chars | **Sí** | Generar con: `openssl rand -hex 32` |
| `GEMINI_API_KEY` | Key de desarrollo | **Sí** | Para pruebas de módulos IA |

### Variables explícitamente prohibidas en staging

| Variable | Por qué |
|---|---|
| `MP_ACCESS_TOKEN` de producción | Procesaría pagos reales |
| `SUPABASE_SERVICE_ROLE_KEY` de producción | Mutaría datos reales de usuarios |
| `DATABASE_URL` de producción | Mutaría estado real de LangGraph |

### Validación local de variables

Antes de configurar staging, verificar que el script reconoce las variables:

```bash
# Cargar .env.local de staging (crear una copia temporal)
node scripts/qa-ai-credits-env-check.mjs
```

---

## 4. Supabase staging

### 4.1 Crear proyecto staging

1. Ir a [app.supabase.com](https://app.supabase.com) → New Project.
2. Nombrar: `profeaplus-staging` (o similar).
3. Guardar: URL, anon key, service role key.

### 4.2 Aplicar migraciones

> ⚠️ Ejecutar solo en el proyecto staging — NUNCA en producción sin autorización.

> ⚠️ **REGLA CRÍTICA — base staging vacía:** No aplicar solo las 4 migraciones de Créditos IA.
> `20260518000000_ai_credits_system.sql` depende de `public.set_updated_at()`, que se define
> en `20260503000000_question_bank_resources.sql`. En un proyecto Supabase vacío se deben
> aplicar las **27 migraciones activas en orden cronológico**, saltando únicamente los archivos
> marcados como `remote_only` (son de 1 línea, no contienen DDL).

Via Supabase Dashboard → SQL Editor → New query, aplicar una por una en este orden:

1. `20260307000000_init.sql`
2. `20260307000001_style_profiles.sql`
3. `20260307000002_documents.sql`
4. `20260307000003_rubrics_assessments.sql`
5. `20260307000004_memories.sql`
6. ~~`20260307000005_remote_only.sql`~~ **← SALTAR**
7. `20260307000006_messages.sql`
8. `20260314000000_fix_usage_insert_and_search_path.sql`
9. ~~`20260426020946_remote_only.sql`~~ **← SALTAR**
10. `20260428000000_pseudonymize_students.sql`
11. `20260501000000_evaluations_roster.sql`
12. `20260501120000_submissions_gradebook.sql`
13. `20260501180000_alert_engine.sql`
14. `20260501210000_teacher_tasks.sql`
15. `20260501220000_messages_links.sql`
16. `20260501230000_weekly_summaries.sql`
17. `20260501231000_weekly_summaries_alignment.sql`
18. `20260503000000_question_bank_resources.sql` ← **define `set_updated_at()`**
19. `20260504000000_reinforcement_suggestions.sql`
20. `20260505000000_quality_checks.sql`
21. `20260506000000_institutional_documents.sql`
22. `20260507000000_admin_access.sql`
23. `20260507130000_user_navigation_preferences.sql`
24. `20260509000000_drop_empty_legacy_tables.sql`
25. `20260509100000_quality_checks_expires_at.sql`
26. `20260509110000_monthly_usage_summaries.sql`
27. `20260510000000_add_mercadopago_subscription_tracking.sql`
28. `20260518000000_ai_credits_system.sql`
29. `20260518001000_ai_credits_engine_functions.sql`

Producción **prohibida**: `pajhtlpltxbaobkuxajm`. Confirmar visualmente que la URL del
Dashboard contiene `/project/giasausvuiyuygmiriyn` antes de ejecutar cualquier migración.

### 4.3 Verificar tablas creadas

En Supabase Dashboard → Table Editor, confirmar existencia de:

- [ ] `profiles`
- [ ] `credit_wallets`
- [ ] `credit_lots`
- [ ] `credit_ledger`
- [ ] `credit_reservations`
- [ ] `monthly_credit_grants`
- [ ] `credit_recharge_products`
- [ ] `credit_recharge_purchases`
- [ ] `ai_operation_catalog`

### 4.4 Verificar RPC

En Supabase Dashboard → Database → Functions, confirmar:

- [ ] `profea_get_credit_balance`

### 4.5 Crear usuario test

En Supabase Dashboard → Authentication → Users:

1. Crear usuario con email de prueba.
2. En Table Editor → `profiles`, asignar `plan = 'aula'` (o `'avanza'` / `'potencia'`) al usuario.

---

## 5. Migraciones

### Orden de aplicación

Aplicar las 27 migraciones activas completas en orden cronológico (ver sección 4.2 para la
lista completa). Las migraciones de Créditos IA son las dos últimas, pero dependen de toda la
cadena anterior — especialmente de `set_updated_at()` definido en la migración 18.

### Verificación post-migración (SQL directo en staging)

```sql
-- Verificar tablas
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'credit_wallets','credit_lots','credit_ledger',
    'credit_reservations','monthly_credit_grants',
    'credit_recharge_products','credit_recharge_purchases',
    'ai_operation_catalog'
  )
ORDER BY table_name;

-- Verificar RPC
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name = 'profea_get_credit_balance';

-- Verificar productos de recarga (columnas reales de la migración)
SELECT code, credits, price_clp, expires_after_days, active
FROM credit_recharge_products
ORDER BY credits;
-- Resultado esperado:
-- recharge_1000_90d | 1000 | 4990  | 90 | true
-- recharge_3000_90d | 3000 | 11990 | 90 | true
-- recharge_6000_90d | 6000 | 19990 | 90 | true

-- Verificar créditos por plan (RPC helper)
SELECT profea_plan_monthly_credits('aula')     AS aula_credits,   -- debe ser 2000
       profea_plan_monthly_credits('avanza')   AS avanza_credits,  -- debe ser 6000
       profea_plan_monthly_credits('potencia') AS potencia_credits; -- debe ser 15000
```

---

## 6. Vercel staging / preview

### 6.1 Configurar variables en Vercel Preview

En Vercel Dashboard → Project → Settings → Environment Variables:

Seleccionar entorno: **Preview** (NO Production).

Agregar/verificar:

```
NEXT_PUBLIC_SUPABASE_URL     = <staging URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY = <staging anon key>
SUPABASE_SERVICE_ROLE_KEY    = <staging service role> [SECRET]
DATABASE_URL                  = <staging pooler URL> [SECRET]
MP_ACCESS_TOKEN               = TEST-xxxx [SECRET]
MP_WEBHOOK_SECRET             = <string aleatorio> [SECRET]
APP_URL                       = https://<preview-url>.vercel.app
AI_CREDITS_UI_ENABLED         = true
AI_CREDITS_ENFORCEMENT_ENABLED = true
CRON_SECRET                   = <openssl rand -hex 32> [SECRET]
GEMINI_API_KEY                = <key de dev> [SECRET]
```

### 6.2 Redeploy

Tras configurar variables, hacer redeploy del preview branch.

### 6.3 Verificar endpoint de salud

```bash
curl https://<preview-url>.vercel.app/api/health
```

---

## 7. MercadoPago sandbox

### 7.1 Obtener credenciales sandbox

1. Ir a [mercadopago.com.ar/developers](https://www.mercadopago.com.ar/developers).
2. Seleccionar app de prueba o crear nueva.
3. Copiar `Access Token` con prefijo `TEST-`.
4. **NUNCA usar el Access Token de Producción en staging.**

### 7.2 Configurar webhook sandbox

1. En MP Dashboard → Tu aplicación → Webhooks.
2. URL del webhook: `https://<preview-url>.vercel.app/api/payments/webhook`
3. Eventos a escuchar: `payment` y `subscription_preapproval`.
4. Copiar el "secret" generado → usarlo como `MP_WEBHOOK_SECRET` en Vercel.

### 7.3 Tarjetas de prueba MercadoPago

Para pago aprobado en sandbox:

| Campo | Valor |
|---|---|
| Número | 4509 9535 6623 3704 |
| Vencimiento | Cualquier fecha futura |
| CVV | 123 |
| Titular | APRO (nombre mágico para aprobación) |

Para pago rechazado:

| Campo | Valor |
|---|---|
| Titular | OTHE (nombre mágico para rechazo) |

Referencia completa: [Tarjetas de prueba MP](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards)

---

## 8. Activación flags en staging

Solo después de completar los pasos 4-7:

```
AI_CREDITS_UI_ENABLED=true          → Vercel Preview env var
AI_CREDITS_ENFORCEMENT_ENABLED=true  → Vercel Preview env var
```

Redeploy tras cada cambio de variable.

**No activar en Production hasta completar sección 13.**

---

## 9. Pruebas funcionales

### 9.1 Barra de créditos IA

- [ ] Iniciar sesión con usuario test.
- [ ] Navegar a cualquier sección de la app.
- [ ] Verificar que aparece barra "Créditos IA: X / Y" en el header.
- [ ] Verificar que el plan es correcto (Aula / Avanza / Potencia).

### 9.2 Historial en Billing

- [ ] Ir a `/app/billing`.
- [ ] Verificar sección "Historial de Créditos IA" visible.
- [ ] Verificar "Resumen" con saldo, créditos del plan, usados.
- [ ] Verificar tabla "Lotes activos" con lote `monthly_plan`.

### 9.3 Confirmación previa (Mensajes)

- [ ] Ir a generación de mensajes para padres.
- [ ] Verificar que aparece diálogo de confirmación con costo en créditos.
- [ ] Confirmar → verificar que el saldo decrece en historial.

### 9.4 Confirmación previa (Banco de preguntas)

- [ ] Ir a banco de preguntas → generar.
- [ ] Verificar diálogo de confirmación.
- [ ] Confirmar → verificar decremento en historial.

### 9.5 Confirmación previa (Recursos pedagógicos)

- [ ] Ir a recursos → generar guía/worksheet.
- [ ] Verificar diálogo de confirmación.

### 9.6 Grant mensual manual

Verificar en Supabase → `monthly_credit_grants` que el usuario test tiene:
- `period_year` = año actual
- `period_month` = mes actual
- `credits_granted` > 0

Si no tiene registro, llamar `ensureMonthlyCreditsForUser` vía SQL o usando la barra de créditos (que lo dispara automáticamente).

---

## 10. Pruebas de recarga sandbox

### 10.1 Flujo completo de recarga

1. Ir a `/app/billing`.
2. Verificar sección "Recargas de Créditos IA" visible con 3 tarjetas.
3. Clic en "Comprar" en cualquier recarga.
4. Verificar redirección a MercadoPago Checkout.
5. Completar pago con tarjeta de prueba (APRO).
6. Verificar redirección a `/app/billing?mp_status=approved`.
7. Verificar banner verde "Pago recibido".

### 10.2 Verificar webhook aplicó créditos

Esperar ~10 segundos y luego:

1. Recargar `/app/billing`.
2. Verificar "Lotes activos" con nuevo lote de tipo "Recarga".
3. Verificar "Últimos movimientos" con entrada "Recarga de créditos" positiva.
4. Verificar saldo aumentado.

### 10.3 Verificar idempotencia

En Supabase → `credit_recharge_purchases`, verificar:
- Existe exactamente 1 fila con el `payment_id` del pago.
- Status `applied`.

Intentar reenviar el mismo webhook manualmente → no debe crear duplicado.

### 10.4 Pago fallido

1. Clic en "Comprar" en una recarga.
2. Completar con tarjeta OTHE (rechazo).
3. Verificar redirección a `/app/billing?mp_status=failed`.
4. Verificar banner rojo.
5. Verificar que el saldo NO cambió.

---

## 11. Prueba de cron dry-run

Desde terminal local o desde el servidor:

```bash
# Dry-run: escanea candidatos sin otorgar créditos
curl -X POST "https://<preview-url>.vercel.app/api/cron/ai-credits/monthly-grants?dryRun=true&limit=10" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

Respuesta esperada:

```json
{
  "ok": true,
  "enforcementEnabled": true,
  "dryRun": true,
  "scanned": 1,
  "granted": 0,
  "skipped": 1,
  "failed": 0,
  "errorCount": 0
}
```

### 11.1 Prueba de cron real (staging solamente)

```bash
# Cron real: otorga créditos (idempotente — safe si ya los tiene)
curl -X POST "https://<preview-url>.vercel.app/api/cron/ai-credits/monthly-grants?limit=5" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

### 11.2 Verificar seguridad del cron

```bash
# Sin token → debe retornar 401
curl -X POST "https://<preview-url>.vercel.app/api/cron/ai-credits/monthly-grants"
# Respuesta: {"ok":false,"error":"unauthorized"}

# Token incorrecto → debe retornar 401
curl -X POST "https://<preview-url>.vercel.app/api/cron/ai-credits/monthly-grants" \
  -H "Authorization: Bearer token-incorrecto"
# Respuesta: {"ok":false,"error":"unauthorized"}
```

---

## 12. Prueba de rollback

Para verificar que el rollback funciona sin romper la app:

1. En Vercel → Environment Variables → Preview:
   - Cambiar `AI_CREDITS_ENFORCEMENT_ENABLED` a `false`.
   - Cambiar `AI_CREDITS_UI_ENABLED` a `false`.
2. Redeploy.
3. Verificar:
   - [ ] La barra de créditos desaparece del header.
   - [ ] La sección de historial desaparece de `/app/billing`.
   - [ ] Las confirmaciones previas no aparecen — flujo legacy directo.
   - [ ] Las operaciones IA siguen funcionando normalmente.
4. Verificar que las tablas en Supabase están intactas (no se borran datos).

---

## 13. Criterio Go / No-Go para producción

### Go ✅ — listo para activar en producción

- [ ] Todos los checks de sección 9 (funcionales) aprobados
- [ ] Flujo de recarga sandbox completo sin errores
- [ ] Webhook aplicó créditos correctamente
- [ ] Idempotencia verificada (sin duplicados)
- [ ] Cron dry-run responde OK
- [ ] Cron real (staging) otorgó créditos correctamente
- [ ] Rollback verificado — app funciona con flags en false
- [ ] Logs de Vercel sin errores críticos
- [ ] 0 usuarios bloqueados por falta de créditos durante las pruebas

### No-Go ❌ — bloquea activación en producción

- Cualquier pago real procesado durante el QA
- Webhook no recibe o ignora eventos `payment`
- Doble cobro detectado en historial
- Usuarios sin plan activo reciben créditos
- Usuarios con plan activo no reciben créditos
- Cron expone user IDs o secretos en respuesta
- Rollback falla (app rota con flags en false)

---

## Apéndice — Comandos de validación local

```bash
# Verificar sistema completo (88 checks estáticos)
node scripts/qa-ai-credits-readiness.mjs

# Verificar variables de entorno
node scripts/qa-ai-credits-env-check.mjs

# Build y tipos
npm run lint
npx tsc --noEmit
npm run build
```

## Apéndice — Activación futura de cron automático en Vercel

Una vez completado el staging, para activar el cron mensual en producción:

1. Crear `vercel.json` en raíz del proyecto:

```json
{
  "crons": [
    {
      "path": "/api/cron/ai-credits/monthly-grants",
      "schedule": "0 6 1 * *"
    }
  ]
}
```

2. Configurar `CRON_SECRET` en Vercel Dashboard → Production.
3. Hacer deploy.

**No hacer esto hasta aprobar el staging completo.**

---

*Generado por PROMPT 11 — Activación Staging Créditos IA — 2026-05-20*
