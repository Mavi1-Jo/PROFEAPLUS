# Profe A+ — Auditoría y diseño técnico del sistema de Créditos IA

**Fecha:** 2026-05-18 (corregido 2026-05-19 — PROMPT 1.1)  
**Estado:** Diseño corregido — Implementación pendiente  
**Prompt:** PROMPT 1 + PROMPT 1.1 — Solo auditoría y diseño, sin modificar código productivo

---

## PARTE 1 — ESTADO ACTUAL

### 1.1 Planes actuales (`src/lib/plans.ts`)

```typescript
free:    { limit: 10,  price: 0,    name: "Gratis"  }
pro:     { limit: 200, price: 4990, name: "Pro"     }
premium: { limit: 600, price: 9990, name: "Premium" }
```

**Problema crítico:** El `limit` representa "acciones" donde 1 acción = 1 punto sin importar si generó un informe completo o un mensaje corto. No hay granularidad de costo.

**Riesgo al cambiar planes:** El webhook de MercadoPago usa `mp_plan` (string libre que coincide con la clave del objeto PLANS). Al cambiar `pro` → `aula`, cualquier webhook pendiente para plan `pro` no encontraría el plan nuevo. **Requiere migración cuidadosa.**

---

### 1.2 Sistema de usage actual (`src/lib/usage.ts`)

| Función | Descripción | Problema |
|---|---|---|
| `getMonthlyUsage(userId)` | Suma `units` de `usage_events` del mes actual | `units` siempre = 1, sin distinción por tipo |
| `assertWithinPlanLimit(userId, eventType, units)` | Verifica si `used + units <= limit` | Acepta `units` pero ningún caller lo usa distinto de 1 |
| `consumeUsageOrThrow(userId, eventType, units)` | Llama `assertWithinPlanLimit` y lanza si supera | No hay reserva previa — puede gastar IA y luego fallar |
| `recordUsageEvent(userId, eventType, units, meta)` | INSERT en `usage_events` | Correcto pero plano — sin créditos reales |

**Patrón actual de cada acción IA:**
```
consumeUsageOrThrow(userId, "evento", 1)   ← antes de IA
[llamada a Gemini]
recordUsageEvent(userId, "evento", 1, {})  ← después de IA
```

**Riesgo:** Si falla entre `consumeUsageOrThrow` y `recordUsageEvent`, el límite NO se consumió pero la IA ya corrió. El usuario puede reintentar hasta que el límite se agote.

---

### 1.3 Eventos de uso registrados actualmente

| Evento (`event_type`) | Archivo | Modelo IA | Unidades | Costo real relativo | Prioridad rediseño |
|---|---|---|---:|---|---|
| `generate_message` | messages.ts | gemini-2.5-flash | 1 | Bajo | Media |
| `generate_report` | report.ts | gemini-2.5-flash + LangGraph | 1 | Alto | Alta |
| `generate_teaching_resource` | resources.ts | gemini-2.5-flash | 1 | Medio-Alto | Alta |
| `generate_question_bank` | question-bank.ts | gemini-2.5-flash | 1 | Alto | Alta |
| `generate_reinforcement_suggestion` | reinforcement.ts | gemini-2.5-flash | 1 | Medio | Media |
| `run_quality_check` | quality-checks.ts | gemini-2.5-flash | 1 | Bajo-Medio | Media |
| `generate_institutional_document` | institutional-documents.ts | gemini-2.5-flash | 1 | Muy Alto | Alta |
| `generate_weekly_summary` | weekly-summary.ts | gemini-2.5-flash | 1 | Medio-Alto | Alta |
| `generate_grading` | grading.ts | LangGraph | 1 | Medio | Media |
| `generate_memory` | memory.ts | gemini-2.5-flash | 1 | Bajo | Baja |
| `generate_style` | style.ts | gemini-2.5-flash | 1 | Bajo | Baja |

**Todos los eventos usan `units = 1` sin importar el costo real.** Un informe completo y un mensaje breve consumen lo mismo.

---

### 1.4 MercadoPago actual

| Componente | Ubicación | Estado |
|---|---|---|
| Client config | `src/lib/mercadopago.ts` | `mpClient` con `MP_ACCESS_TOKEN` |
| Checkout | `src/app/api/payments/checkout/route.ts` | Crea PreApproval mensual con back_url |
| Webhook | `src/app/api/payments/webhook/route.ts` | Verifica HMAC, actualiza `profiles.plan` |
| Firma | `src/lib/mercadopago-webhook.ts` | HMAC SHA-256 con `MP_WEBHOOK_SECRET` |
| Tracking | `subscriptions` table | `mp_preapproval_id`, `mp_status`, `mp_plan` |

**Relación actual:** Webhook → actualiza `profiles.plan` (string: `free/pro/premium`) → `usage.ts` lee `profiles.plan` para determinar límite.

**Riesgo al agregar créditos:** El webhook deberá además otorgar créditos mensuales al activar/renovar plan, no solo cambiar el campo `plan`. Esto requiere coordinación webhook ↔ credit_ledger.

---

### 1.5 Tablas actuales relacionadas con billing/usage

| Tabla | Columnas clave | Uso |
|---|---|---|
| `profiles` | `user_id`, `plan` | Plan activo del usuario |
| `subscriptions` | `user_id`, `provider`, `mp_preapproval_id`, `mp_status`, `mp_plan` | Tracking MP |
| `usage_events` | `user_id`, `event_type`, `units`, `meta`, `created_at` | Log plano de uso |
| `monthly_usage_summaries` | `user_id`, `year`, `month`, `event_type`, `total_units`, `total_count` | Agregados mensuales |

---

## PARTE 2 — NUEVOS PLANES APROBADOS

```
Plan Aula    — $7.990/mes  — 2.000 créditos IA mensuales
Plan Avanza  — $14.990/mes — 6.000 créditos IA mensuales  [Recomendado]
Plan Potencia — $24.990/mes — 15.000 créditos IA mensuales

Recargas one-shot (vencen 90 días desde la compra):
+1.000 créditos — $4.990
+3.000 créditos — $11.990
+6.000 créditos — $19.990
```

**Plan gratis/demo:** Pendiente de definición final. Se recomienda pocos créditos promocionales para probar funciones livianas, con protección antiabuso. No implementar sin aprobación explícita.

---

### 2.1 Estrategia comercial de precios

Las recargas son intencionalmente más caras por crédito que los planes mensuales para mantener el incentivo de upgrade.

| Producto | Precio | Créditos | Costo/crédito | Diferencia vs Avanza |
|---|---:|---:|---:|---:|
| Plan Aula | $7.990 | 2.000 | ~$4,00 | +60% |
| Plan Avanza | $14.990 | 6.000 | ~$2,50 | base |
| Plan Potencia | $24.990 | 15.000 | ~$1,67 | −33% |
| Recarga 1.000 | $4.990 | 1.000 | ~$4,99 | +100% |
| Recarga 3.000 | $11.990 | 3.000 | ~$4,00 | +60% |
| Recarga 6.000 | $19.990 | 6.000 | ~$3,33 | +33% |

**Conclusión:** Si el docente necesita créditos extra de forma puntual, compra recarga. Si compra recargas de forma recurrente, le conviene subir de plan. La UI debe detectar este patrón y sugerir upgrade activamente.

---

### 2.2 Reglas de vencimiento y acumulación

| Tipo | Vencimiento | Se acumulan | Gestionado en |
|---|---|---|---|
| Créditos mensuales del plan | Al final del ciclo mensual | **No** — se reinician cada ciclo | `credit_lots` |
| Créditos de recarga | 90 días desde la compra | Sí — hasta que vencen | `credit_lots` |
| Créditos promocionales | Según promoción | Según promoción | `credit_lots` |

**Orden de consumo:** El sistema descuenta primero los créditos con `expires_at` más próximo (FIFO por vencimiento). Las recargas próximas a vencer se consumen antes que los créditos mensuales recién asignados.

**Señal de upgrade:** Si un usuario realiza 2+ recargas en el mismo ciclo mensual, la UI debe mostrar recomendación de subir de plan.

---

### 2.3 Mapeo de renombrado necesario

| Plan antiguo | Plan nuevo | Cambio de límite | Clave código |
|---|---|---|---|
| `free` | Sin cambio (pendiente definición) | — | `free` |
| `pro` | `aula` | 200 acciones → 2.000 créditos | `aula` |
| `premium` | `avanza` | 600 acciones → 6.000 créditos | `avanza` |
| *(nuevo)* | `potencia` | — → 15.000 créditos | `potencia` |

---

## PARTE 3 — ARQUITECTURA DE CRÉDITOS PROPUESTA

### 3.1 Principios de diseño

1. **Ledger como fuente de verdad**: Cada crédito gastado, otorgado o recargado tiene una entrada en `credit_ledger`. El saldo nunca se actualiza directamente.
2. **Reserva → Confirmación → Reembolso**: Antes de invocar IA, se reservan créditos. Tras éxito, se confirman. Ante fallo, se reembolsan.
3. **Sin hablar de tokens**: El usuario solo ve "Créditos IA".
4. **Estimación previa para acciones caras**: Acciones >100 créditos muestran diálogo de confirmación.
5. **Modo ahorro disponible**: Para acciones costosas, el usuario puede elegir versión reducida.
6. **Multi-tenant seguro**: RLS garantiza que cada usuario solo ve sus propios créditos.

---

### 3.2 Tablas futuras propuestas

---

#### `credit_wallets`

**Objetivo:** Saldo actual por usuario. Se actualiza como vista materializada del ledger, pero se mantiene también como columna para consultas rápidas.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users UNIQUE` | Un wallet por usuario |
| `balance` | `integer NOT NULL DEFAULT 0` | Créditos disponibles actuales |
| `monthly_grant` | `integer NOT NULL DEFAULT 0` | Créditos del plan actual |
| `plan_type` | `text NOT NULL DEFAULT 'free'` | Plan activo |
| `period_start` | `timestamptz` | Inicio del período mensual actual |
| `period_end` | `timestamptz` | Fin del período mensual actual |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz NOT NULL DEFAULT now()` | |

**Índices:** `idx_credit_wallets_user_id` (unique)  
**RLS:** Usuario solo ve/modifica su propio wallet. Service role puede actualizar.  
**Notas:** El `balance` es la suma rápida de `credits_remaining` de todos los lotes activos en `credit_lots`. Se actualiza en cada transacción del ledger. Nunca modificar directamente sin insertar en ledger primero.

---

#### `credit_lots`

**Objetivo:** Lotes de créditos por fuente y vencimiento. Permite gestionar el orden de consumo (FIFO por vencimiento) y distinguir créditos mensuales de recargas. Es la tabla central para el manejo de vencimientos.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users` | |
| `source_type` | `text NOT NULL` | `monthly_plan`, `recharge`, `promo`, `manual_adjustment` |
| `source_id` | `text` | ID del purchase o grant de origen (clave de idempotencia) |
| `credits_granted` | `integer NOT NULL` | Créditos originales del lote |
| `credits_remaining` | `integer NOT NULL` | Créditos aún disponibles (≥ 0) |
| `expires_at` | `timestamptz` | `null` = no vence; recargas = now() + 90 days; mensual = fin del ciclo |
| `period_start` | `timestamptz` | Inicio del período (solo para lotes mensuales) |
| `period_end` | `timestamptz` | Fin del período (solo para lotes mensuales) |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `metadata` | `jsonb NOT NULL DEFAULT '{}'` | Info adicional del lote |

**Índices:**
- `idx_credit_lots_user_id`
- `idx_credit_lots_user_active` `(user_id) WHERE credits_remaining > 0` (consultas de saldo rápido)
- `idx_credit_lots_expires_at` (para orden de consumo FIFO por vencimiento)

**RLS:** Usuario solo lee sus propios lotes. Service role crea y actualiza.  
**Regla de consumo:** Al descontar créditos, seleccionar lotes con `credits_remaining > 0` ordenados por `expires_at ASC NULLS LAST`. Descontar de los que vencen antes.  
**Renovación mensual:** Al iniciar nuevo ciclo, el lote anterior se marca `credits_remaining = 0` (no se acumulan). Se crea un lote nuevo.  
**Recargas:** Crean un nuevo lote con `source_type = 'recharge'` y `expires_at = now() + interval '90 days'`.

---

#### `credit_ledger`

**Objetivo:** Log inmutable de cada movimiento de créditos. Fuente de verdad absoluta.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users` | |
| `type` | `text NOT NULL` | `grant_monthly`, `grant_recharge`, `reserve`, `commit`, `refund`, `adjustment` |
| `amount` | `integer NOT NULL` | Positivo = crédito, Negativo = débito |
| `balance_after` | `integer NOT NULL` | Saldo resultante (snapshot) |
| `operation_type` | `text` | e.g. `generate_report`, `generate_message` |
| `reservation_id` | `uuid` | FK a credit_reservations |
| `lot_id` | `uuid` | FK a credit_lots — lote del que se consumieron los créditos |
| `source` | `text` | `monthly_plan`, `recharge`, `promo`, `manual` — origen del crédito |
| `source_id` | `text` | ID del purchase o grant de origen |
| `expires_at` | `timestamptz` | Solo en entradas `grant_*` — cuándo vencen los créditos otorgados |
| `plan_type` | `text` | Plan vigente en el momento de la transacción |
| `meta` | `jsonb NOT NULL DEFAULT '{}'` | `{model, mode, tokens_used, module, period}` |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |

**Índices:**
- `idx_credit_ledger_user_id` 
- `idx_credit_ledger_user_id_created_at` (para paginación de historial)
- `idx_credit_ledger_reservation_id` (para commit/refund)
- `idx_credit_ledger_type` (para filtros por tipo)

**RLS:** Usuario solo lee su propio ledger. Solo service role puede insertar.  
**Notas:** NUNCA eliminar filas. Si hay error, insertar entrada de ajuste con type=`adjustment`.

---

#### `credit_reservations`

**Objetivo:** Gestiona el ciclo reserva → confirmación/reembolso de créditos para acciones de larga duración.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users` | |
| `operation_type` | `text NOT NULL` | e.g. `generate_report` |
| `estimated_credits` | `integer NOT NULL` | Créditos reservados estimados |
| `final_credits` | `integer` | Créditos realmente consumidos (null si pendiente) |
| `status` | `text NOT NULL DEFAULT 'pending'` | `pending`, `committed`, `refunded`, `expired` |
| `mode` | `text` | `standard`, `ahorro`, `completo` |
| `meta` | `jsonb NOT NULL DEFAULT '{}'` | Contexto de la operación |
| `expires_at` | `timestamptz NOT NULL DEFAULT now() + interval '10 minutes'` | Auto-expiración |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `resolved_at` | `timestamptz` | Momento de commit o refund |

**Índices:**
- `idx_credit_reservations_user_id`
- `idx_credit_reservations_status`
- `idx_credit_reservations_expires_at` (para cron de limpieza)

**RLS:** Usuario solo lee sus propias reservas.  
**Notas:** Un cron job cada 15 minutos debe expirar reservas `pending` vencidas y reembolsar los créditos.

---

#### `ai_operation_catalog`

**Objetivo:** Catálogo de operaciones IA con sus créditos base, rangos y configuración.

| Columna | Tipo | Descripción |
|---|---|---|
| `operation_type` | `text PK` | Identificador único de la operación |
| `display_name` | `text NOT NULL` | Nombre visible al usuario |
| `module` | `text NOT NULL` | Módulo al que pertenece |
| `credits_min` | `integer NOT NULL` | Créditos mínimos esperados |
| `credits_max` | `integer NOT NULL` | Créditos máximos esperados |
| `credits_estimate` | `integer NOT NULL` | Estimación por defecto para mostrar |
| `requires_confirmation` | `boolean NOT NULL DEFAULT false` | Si >100 créditos, mostrar confirmación |
| `has_ahorro_mode` | `boolean NOT NULL DEFAULT false` | Si tiene modo ahorro disponible |
| `credits_ahorro_estimate` | `integer` | Estimación en modo ahorro |
| `model` | `text` | Modelo IA usado |
| `active` | `boolean NOT NULL DEFAULT true` | |
| `updated_at` | `timestamptz NOT NULL DEFAULT now()` | |

**RLS:** Solo lectura para usuarios autenticados. Solo service role puede modificar.

---

#### `credit_recharge_products`

**Objetivo:** Catálogo de productos de recarga disponibles.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `credits` | `integer NOT NULL` | Créditos que otorga |
| `price_clp` | `integer NOT NULL` | Precio en CLP |
| `display_name` | `text NOT NULL` | e.g. "+1.000 créditos" |
| `active` | `boolean NOT NULL DEFAULT true` | |
| `mp_preference_template` | `jsonb` | Template para crear preferencia MP |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |

---

#### `credit_recharge_purchases`

**Objetivo:** Historial de recargas completadas.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users` | |
| `product_id` | `uuid REFERENCES credit_recharge_products` | |
| `credits_granted` | `integer NOT NULL` | |
| `price_paid_clp` | `integer NOT NULL` | |
| `payment_provider` | `text NOT NULL DEFAULT 'mercadopago'` | |
| `payment_id` | `text` | ID de pago en MP |
| `status` | `text NOT NULL DEFAULT 'pending'` | `pending`, `approved`, `rejected` |
| `meta` | `jsonb NOT NULL DEFAULT '{}'` | |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |

---

#### `monthly_credit_grants`

**Objetivo:** Registro de cada otorgamiento mensual de créditos por plan.

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `uuid PK default gen_random_uuid()` | |
| `user_id` | `uuid NOT NULL REFERENCES auth.users` | |
| `plan_type` | `text NOT NULL` | Plan en el momento del otorgamiento |
| `credits_granted` | `integer NOT NULL` | |
| `period_year` | `integer NOT NULL` | |
| `period_month` | `integer NOT NULL` | 1-12 |
| `granted_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `source` | `text NOT NULL DEFAULT 'plan_renewal'` | `plan_renewal`, `manual`, `correction` |

**Índices:** `idx_monthly_credit_grants_user_period` UNIQUE `(user_id, period_year, period_month)`  
**Notas:** Previene doble otorgamiento en el mismo período.

---

### 3.3 Funciones server-side futuras

---

#### `getCreditBalance(userId)`

**Objetivo:** Retorna el saldo de créditos disponibles + resumen del período.  
**Input:** `userId: string`  
**Output:** `{ balance, monthly_grant, plan_type, period_start, period_end, used_this_period }`  
**Validaciones:** Usuario autenticado. RLS garantiza ownership.  
**Dónde se usaría:** Barra global de créditos, billing page, antes de acciones.

---

#### `estimateCredits(operationType, inputSize?)`

**Objetivo:** Estima los créditos que consumirá una operación antes de ejecutarla.  
**Input:** `{ operationType: string, inputSize?: 'short'|'medium'|'long', mode?: 'ahorro'|'standard'|'completo' }`  
**Output:** `{ estimated, min, max, requires_confirmation, ahorro_estimate }`  
**Validaciones:** Lookup en `ai_operation_catalog`.  
**Dónde se usaría:** Antes de mostrar el botón "Generar" en cualquier módulo IA.

---

#### `reserveCredits(userId, operationType, estimatedCredits, metadata)`

**Objetivo:** Reserva créditos antes de invocar la IA. Debita el saldo temporalmente.  
**Input:** `{ userId, operationType, estimatedCredits, mode, meta }`  
**Output:** `{ reservation_id, balance_after, expires_at }`  
**Validaciones:** `balance >= estimatedCredits`. Si no alcanza, retorna error con opción de recarga.  
**Transacción:** INSERT en `credit_reservations` + INSERT en `credit_ledger` (type=`reserve`, amount=-estimatedCredits) + UPDATE `credit_wallets.balance`.  
**Riesgos:** Doble reserva si el caller reintenta. Proteger con idempotency key.  
**Reemplaza:** `consumeUsageOrThrow` (progresivamente).

---

#### `commitCredits(reservationId, finalCredits, metadata)`

**Objetivo:** Confirma el gasto real tras éxito de la IA.  
**Input:** `{ reservationId, finalCredits, meta }`  
**Output:** `{ ok, balance_after, refunded_diff }`  
**Lógica:** Si `finalCredits < estimatedCredits`, reembolsa la diferencia. Si `finalCredits > estimatedCredits` (raro), descuenta extra con límite de saldo disponible.  
**Transacción:** UPDATE `credit_reservations.status='committed'` + INSERT en `credit_ledger` (type=`commit`) + UPDATE `credit_wallets.balance`.  
**Reemplaza:** `recordUsageEvent` (progresivamente).

---

#### `refundCredits(reservationId, reason)`

**Objetivo:** Reembolsa créditos reservados si la generación IA falla.  
**Input:** `{ reservationId, reason }`  
**Output:** `{ ok, balance_after }`  
**Transacción:** UPDATE `credit_reservations.status='refunded'` + INSERT en `credit_ledger` (type=`refund`) + UPDATE `credit_wallets.balance`.  
**Dónde se usaría:** En el `catch` de todas las acciones IA.

---

#### `grantMonthlyCredits(userId, planType)`

**Objetivo:** Otorga los créditos mensuales al renovar o activar un plan.  
**Input:** `{ userId, planType, periodYear, periodMonth }`  
**Output:** `{ ok, credits_granted, balance_after }`  
**Validaciones:** Verifica que no exista ya una fila en `monthly_credit_grants` para ese período. Si existe, no duplicar.  
**Transacción:** INSERT en `monthly_credit_grants` (con UNIQUE constraint como guard) + INSERT en `credit_ledger` (type=`grant_monthly`) + UPDATE `credit_wallets`.  
**Dónde se usaría:** En el webhook de MercadoPago al recibir `authorized` o renovación.

---

#### `applyCreditRecharge(userId, rechargeProductId, paymentId)`

**Objetivo:** Aplica una recarga de créditos tras pago aprobado.  
**Input:** `{ userId, rechargeProductId, paymentId }`  
**Output:** `{ ok, credits_granted, balance_after }`  
**Validaciones:** Verifica que `paymentId` no fue ya procesado (idempotency).  
**Transacción:** INSERT en `credit_recharge_purchases` + INSERT en `credit_ledger` (type=`grant_recharge`) + UPDATE `credit_wallets`.

---

#### `getCreditUsageSummary(userId, year, month)`

**Objetivo:** Resumen de consumo por módulo en un período.  
**Input:** `{ userId, year?, month? }`  
**Output:** `{ total_used, by_operation: [{operation_type, credits_used, count}], top_consumer }`  
**Dónde se usaría:** Modal de detalle de créditos, billing page, reporting admin.

---

### 3.4 Transición desde sistema actual

**Estrategia:** Coexistencia temporal durante migración.

```
Fase A (actual):     assertWithinPlanLimit → IA → recordUsageEvent
Fase B (migración):  reserveCredits → IA → commitCredits/refundCredits
                     (assertWithinPlanLimit como fallback de seguridad secundario)
Fase C (post-migra): Solo sistema de créditos, sin assertWithinPlanLimit
```

**No eliminar `assertWithinPlanLimit`** hasta que todos los módulos estén en Fase B.

---

## PARTE 4 — CATÁLOGO INICIAL DE OPERACIONES Y CRÉDITOS

| operation_type | Nombre visible | Módulo | Créditos base | Rango | Modo ahorro | Modo completo | Confirmación previa | Notas |
|---|---|---:|---:|---:|---|---|---|---|
| `generate_message_short` | Mensaje a apoderado | Comunicaciones | 8 | 5–12 | No | No | No | Un mensaje simple |
| `generate_message_task` | Mensaje desde tarea | Comunicaciones | 8 | 5–12 | No | No | No | |
| `generate_message_alert` | Mensaje desde alerta | Comunicaciones | 8 | 5–12 | No | No | No | |
| `run_quality_check` | Revisión pedagógica | Revisor | 12 | 8–18 | No | No | No | Depende del largo del texto |
| `generate_grading` | Corrección con IA | Evaluaciones | 15 | 10–25 | No | No | No | Por envío, no por rúbrica |
| `generate_memory` | Perfil cognitivo alumno | Seguimiento | 10 | 8–15 | No | No | No | Interno, baja frecuencia |
| `generate_style` | Estilo de redacción | Configuración | 10 | 8–15 | No | No | No | Se hace pocas veces |
| `generate_reinforcement_suggestion` | Plan de reforzamiento | Seguimiento | 40 | 30–60 | Sí (20 cr.) | Sí (80 cr.) | Sí (>50) | Varía por nro estudiantes |
| `generate_weekly_summary` | Resumen semanal | Seguimiento | 100 | 80–180 | Sí (50 cr.) | Sí (180 cr.) | Sí | Depende de eventos del curso |
| `generate_report_brief` | Informe breve | Informes | 40 | 30–50 | No | No | Sí (>30) | Sin evidencia extendida |
| `generate_report_full` | Informe completo con evidencia | Informes | 90 | 70–120 | Sí (40 cr.) | Sí (120 cr.) | Sí | Con contexto completo |
| `generate_question_bank` | Banco de preguntas (10) | Banco | 120 | 80–160 | Sí (60 cr.) | Sí (160 cr.) | Sí | Por cada 10 preguntas |
| `generate_teaching_resource_simple` | Recurso pedagógico simple | Materiales | 100 | 80–140 | No | No | Sí | Guía o actividad corta |
| `generate_teaching_resource_guide` | Guía imprimible | Materiales | 170 | 120–220 | Sí (80 cr.) | Sí (220 cr.) | Sí | Con estructura completa |
| `generate_institutional_document` | Documento escolar institucional | Materiales | 250 | 160–350 | Sí (120 cr.) | Sí (350 cr.) | Sí | Alta variabilidad |
| `generate_lesson_plan` | Planificación de clase | Planificador | 65 | 40–90 | No | No | Sí | Futuro |
| `generate_weekly_plan` | Planificación semanal | Planificador | 265 | 180–350 | Sí | Sí | Sí | Futuro |
| `generate_monthly_map` | Mapa mensual | Planificador | 525 | 350–700 | Sí | Sí | Sí | Futuro |
| `generate_presentation_text` | Presentación (solo texto) | Materiales | 625 | 450–800 | Sí | Sí | Sí | Futuro |
| `generate_presentation_images` | Presentación con imágenes | Materiales | 1800 | 1200–2400 | Sí | Sí | Sí | Futuro — muy caro |
| `generate_monthly_full_package` | Mes completo (planif. + materiales) | Planificador | 4500 | 3000–6000 | Sí | Sí | Sí | Futuro — máximo consumo |

**Reglas del catálogo:**
- Operaciones con base ≤ 25 créditos: ejecución directa, sin confirmación.
- Operaciones con base 26–99 créditos: confirmación recomendada (configurable).
- Operaciones con base ≥ 100 créditos: confirmación obligatoria + opción modo ahorro.
- Operaciones con base ≥ 500 créditos: siempre modo ahorro disponible, confirmación muy explícita.

---

## PARTE 5 — DISEÑO UI/UX DE CRÉDITOS

### 5.1 Barra global de créditos (no invasiva)

**Ubicación:** Dentro del sidebar desktop, debajo del logo o sobre el área de footer. En mobile, en el header como chip compacto al lado del hamburguesa.

**Desktop (sidebar):**
```
┌─────────────────────────────────────────┐
│  Créditos IA            4.820 / 6.000   │
│  ████████████████░░░░░░░ 80% usado      │
│  Ritmo del mes: ✓ correcto              │
└─────────────────────────────────────────┘
```

**Mobile (header chip):**
```
[☁ 4.820 cr.]  ← toca para ver detalle
```

**Colores por estado:**
- Verde / normal: 0%–60% usado
- Amarillo / moderado: 61%–80% usado
- Naranja / acelerado: 81%–90% usado
- Rojo / crítico: 91%–99% usado
- Rojo sólido / agotado: 100% usado

**Texto del ritmo:**
- < 60% a mitad de mes: "Ritmo del mes: ✓ correcto"
- > 75% en primera semana: "⚠ Consumo acelerado"
- > 90% en cualquier momento: "⚡ Pocos créditos disponibles"
- 100%: "Sin créditos. Recarga o espera el próximo ciclo."

---

### 5.2 Modal de detalle de créditos

Accesible desde la barra o desde `/app/billing`.

```
┌──────────────────────────────────────────────┐
│  Créditos IA — Mayo 2026                    X │
├──────────────────────────────────────────────┤
│  Plan Avanza · Ciclo: 1–31 mayo              │
│                                              │
│  Disponibles:  4.820   ████████████░░ 80%    │
│  Usados:       1.180                         │
│  Total mensual: 6.000                        │
│                                              │
│  Recargas activas: ninguna                   │
├──────────────────────────────────────────────┤
│  Principales consumos del mes                │
│  Informe completo ×3 ............. 270 cr.  │
│  Recursos pedagógicos ×2 ......... 200 cr.  │
│  Banco de preguntas ×1 ........... 120 cr.  │
│  Otros ........................... 590 cr.  │
├──────────────────────────────────────────────┤
│  💡 Tip: Usa "modo ahorro" en informes       │
│     para ahorrar hasta un 55% de créditos.  │
├──────────────────────────────────────────────┤
│  [Ver historial completo]  [Recargar ahora] │
└──────────────────────────────────────────────┘
```

---

### 5.3 Confirmación antes de acciones caras

```
┌──────────────────────────────────────────────┐
│  ⚡ Esta acción usa créditos IA              │
│                                              │
│  Banco de preguntas (10)                     │
│  Estimación: ~120 créditos                   │
│  Te quedarían: ~4.700 créditos este mes      │
│                                              │
│  ┌─────────────────────────────────────┐     │
│  │ Modo ahorro:    ~60 cr.  (básico)  │     │
│  │ Modo estándar: ~120 cr. (completo) │ ←   │
│  └─────────────────────────────────────┘     │
│                                              │
│  [Generar en modo estándar]                  │
│  [Usar modo ahorro (60 cr.)]                 │
│  [Cancelar]                                  │
└──────────────────────────────────────────────┘
```

---

### 5.4 Estado "sin créditos"

```
┌──────────────────────────────────────────────┐
│  🔴 Sin créditos IA disponibles              │
│                                              │
│  Tu ciclo mensual renueva el 1 de junio.     │
│  Faltan 8 días.                              │
│                                              │
│  ¿Necesitas generar ahora?                   │
│                                              │
│  [+ Recargar 1.000 créditos — $4.990]        │
│  [+ Recargar 3.000 créditos — $11.990]       │
│  [+ Recargar 6.000 créditos — $19.990]       │
│                                              │
│  [Mejorar plan →]                            │
└──────────────────────────────────────────────┘
```

---

## PARTE 6 — NUEVOS PLANES EN UI DE FACTURACIÓN

### Copy propuesto para billing page

```
## Plan Aula — $7.990/mes
2.000 Créditos IA mensuales

Ideal para:
- Docentes con 1–2 cursos
- Informes ocasionales
- Mensajes y reforzamientos regulares

Uso aproximado:
- ~20 informes breves, o
- ~8 informes completos, o
- ~16 recursos pedagógicos, o
- ~250 mensajes a apoderados

⚠️ Nota: funciones de alto consumo como documentos
   institucionales o bancos de preguntas extensos
   pueden agotar rápidamente los créditos. Para uso
   intensivo, considera Plan Avanza.

---

## Plan Avanza — $14.990/mes [Recomendado]
6.000 Créditos IA mensuales

Ideal para:
- Docentes con 2–4 cursos
- Uso frecuente de informes y recursos
- Jefes de curso con comunicaciones regulares

Uso aproximado:
- ~66 informes breves, o
- ~25 informes completos, o
- ~50 recursos pedagógicos, o
- ~50 bancos de preguntas, o
- ~750 mensajes a apoderados

---

## Plan Potencia — $24.990/mes
15.000 Créditos IA mensuales

Ideal para:
- Docentes con 4+ cursos
- Coordinadores UTP o líderes pedagógicos
- Uso del futuro planificador mensual de clases
- Generación intensiva de materiales

Uso aproximado:
- ~150+ informes breves, o
- ~60+ informes completos, o
- ~30 planificaciones semanales (futuro)

---

## Recargas de Créditos IA
Sin compromisos. Se aplican inmediatamente.

+1.000 créditos — $4.990  (precio/crédito: $4,99) — vencen 90 días
+3.000 créditos — $11.990 (precio/crédito: $4,00) — vencen 90 días — Ahorro 20%
+6.000 créditos — $19.990 (precio/crédito: $3,33) — vencen 90 días — Ahorro 33%
```

---

## PARTE 7 — PLANIFICADOR DE CLASES MENSUAL (futuro)

### 7.1 Concepto

Un módulo que permite al docente subir el programa institucional del mes (PDF/DOCX/texto), seleccionar curso, asignatura, mes, y generar un mapa pedagógico completo navegable y aprobable semana por semana.

**Ubicación en navegación:** Materiales > Planificador de clases

### 7.2 Flujo de usuario

```
1. Subir documento fuente (programa, planificación anual, syllabus)
2. Elegir: curso, asignatura, mes, nro. clases/semana, horas
3. Extraer contexto (barato: 20 créditos)
4. Generar mapa mensual (resumen liviano: 50 créditos)
5. Mostrar estimación total del plan completo
6. Docente aprueba semana por semana
7. Para cada semana aprobada → generar materiales
8. Modo ahorro: solo texto y estructura
9. Modo estándar: texto + guías de actividades
10. Modo completo: texto + guías + evaluaciones + reforzamiento
11. (Futuro) Modo presentación: + slides con imágenes
```

### 7.3 Tablas futuras del planificador

**`monthly_lesson_projects`** — Proyecto mensual de planificación  
Columnas clave: `id`, `user_id`, `course_id`, `subject`, `year`, `month`, `source_document_id`, `status` (draft/in_progress/completed), `total_credits_used`

**`monthly_lesson_weeks`** — Semanas dentro del proyecto  
Columnas clave: `id`, `project_id`, `week_number`, `week_start`, `week_end`, `status` (pending/approved/generated), `approved_at`, `credits_used`

**`monthly_lesson_classes`** — Clases individuales dentro de cada semana  
Columnas clave: `id`, `week_id`, `class_number`, `topic`, `objectives`, `duration_minutes`, `type` (theory/lab/evaluation/review)

**`monthly_lesson_materials`** — Materiales generados para cada clase  
Columnas clave: `id`, `class_id`, `material_type` (guide/activity/evaluation/reinforcement/slides), `content_json`, `mode` (ahorro/standard/complete), `credits_used`, `status`

**`monthly_lesson_approvals`** — Log de aprobaciones docentes  
Columnas clave: `id`, `week_id`, `approved_by`, `approved_at`, `notes`

**`institutional_source_documents`** — Documentos fuente subidos  
Columnas clave: `id`, `user_id`, `filename`, `extracted_text`, `subject`, `course_level`, `year`, `uploaded_at`

### 7.4 Créditos por fase del planificador

| Fase | Modo ahorro | Modo estándar | Modo completo |
|---|---:|---:|---:|
| Extracción contexto | 15 | 20 | 25 |
| Mapa mensual | 30 | 50 | 80 |
| Semana completa (aprobada) | 120 | 265 | 450 |
| Mes completo (4 semanas) | ~540 | ~1.120 | ~1.880 |
| + Presentaciones (futuro) | — | — | +3.200 |

---

## PARTE 8 — MATRIZ DE RIESGOS

| Riesgo | Tipo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|---|
| Usuario gasta créditos en 3 días | UX | Alta | Medio | Barra de ritmo, alertas tempranas, modo ahorro |
| Frustración por confirmaciones | UX | Media | Medio | Confirmación solo para >100 créditos; modo rápido opcional |
| Costo IA real no correlaciona con créditos | Técnico | Media | Alto | Revisar catálogo mensualmente con datos reales de uso |
| Falla entre reserva y commit → saldo inconsistente | Técnico | Media | Alto | Cron de limpieza de reservas expiradas + ledger como truth |
| Webhook MP duplicado aplica créditos dos veces | Técnico | Baja | Alto | `monthly_credit_grants` con UNIQUE (user_id, year, month) |
| Recarga mal aplicada | Técnico | Baja | Alto | `credit_recharge_purchases.payment_id` unique, idempotency key |
| Pérdida de trazabilidad | Técnico | Baja | Alto | Ledger inmutable, nunca DELETE |
| RLS mal configurado expone datos de otro usuario | Seguridad | Baja | Muy Alto | Auditar RLS con service role. Test automatizado de cross-user access |
| Usuario admin/test consume créditos reales | Operacional | Media | Bajo | Flag `is_test_account` en `profiles`, excluir de billing |
| Migración planes antiguos (pro→aula) | Migración | Alta | Medio | Script de migración cuidadoso + notificación a usuarios activos |
| Usuarios con `profiles.plan = 'pro'` sin wallet | Migración | Alta | Medio | Crear wallets retroactivos en migración inicial |
| Webhooks MP para plan 'pro' después del renombrado | Migración | Media | Alto | Mapeo de nombres en webhook antes de cambiar `plans.ts` |

---

## PARTE 9 — PLAN DE IMPLEMENTACIÓN POR PROMPTS

### PROMPT 2 — Base de datos: tablas de créditos
**Objetivo:** Crear todas las tablas y migraciones del sistema de créditos.  
**Archivos:** `supabase/migrations/2026XXXX_credit_system.sql`  
**Incluye:** `credit_wallets`, `credit_ledger`, `credit_reservations`, `ai_operation_catalog`, `credit_recharge_products`, `credit_recharge_purchases`, `monthly_credit_grants`  
**Validaciones:** `npx supabase db push` en local, lint SQL, sin romper schema existente.  
**Dependencia:** Requiere aprobación de PROMPT 1.

### PROMPT 3 — Motor server-side de créditos
**Objetivo:** Implementar todas las funciones de créditos en `src/lib/credits.ts`.  
**Archivos:** `src/lib/credits.ts` (nuevo), test unitario básico  
**Incluye:** `getCreditBalance`, `reserveCredits`, `commitCredits`, `refundCredits`, `grantMonthlyCredits`, `applyCreditRecharge`, `estimateCredits`, `getCreditUsageSummary`  
**Validaciones:** TypeScript, lint, test con usuario de prueba.  
**Dependencia:** Requiere PROMPT 2 aprobado y migrado.

### PROMPT 4 — UI global de créditos
**Objetivo:** Barra de créditos en sidebar, chip mobile, modal de detalle.  
**Archivos:** `src/components/credits/credit-bar.tsx`, `src/components/credits/credit-modal.tsx`, `src/app/app/layout.tsx`  
**Validaciones:** Responsive 320px–desktop, modo claro/oscuro, sin romper navegación.  
**Dependencia:** Requiere PROMPT 3.

### PROMPT 5 — Planes y facturación UI
**Objetivo:** Actualizar billing page con nuevos planes, recargas y nueva UI de créditos.  
**Archivos:** `src/app/app/billing/page.tsx`, `src/lib/plans.ts`, `src/components/billing/upgrade-plan-button.tsx`  
**Incluye:** Nuevos planes (aula/avanza/potencia), catálogo de recargas, nueva copy comercial.  
**Validaciones:** No romper webhook MP hasta que el mapeo esté listo.  
**Dependencia:** Requiere PROMPT 3 y coordinación cuidadosa con MercadoPago.

### PROMPT 6 — Adaptar acciones IA al sistema de créditos
**Objetivo:** Reemplazar `consumeUsageOrThrow` → `reserveCredits` + `commitCredits/refundCredits` en todos los módulos.  
**Archivos:** Todos los `src/app/actions/*.ts` que usan IA.  
**Incluye:** Migración por módulo, confirmación previa en acciones caras, modo ahorro.  
**Orden sugerido:** messages → quality-checks → reinforcement → report → resources → question-bank → weekly-summary → institutional-documents  
**Dependencia:** Requiere PROMPT 3 y PROMPT 5 (billing + plans actualizados).

### PROMPT 7 — Webhook MP actualizado para créditos
**Objetivo:** Actualizar webhook para otorgar créditos al activar/renovar plan.  
**Archivos:** `src/app/api/payments/webhook/route.ts`, `src/app/api/payments/checkout/route.ts`  
**Incluye:** `grantMonthlyCredits` en webhook, mapeo plan strings (pro→aula), checkout para recargas.  
**Validaciones:** Test con sandbox MP, verificar idempotencia.  
**Dependencia:** Requiere PROMPT 3 + PROMPT 5.

### PROMPT 8 — Planificador de clases (fase base)
**Objetivo:** Crear módulo de planificación mensual con subida de documento fuente.  
**Archivos:** `src/app/app/planificador-clases/page.tsx`, tablas del planificador.  
**Incluye:** Upload de documento, extracción de contexto, mapa mensual.  
**Dependencia:** Requiere PROMPT 6 (sistema de créditos integrado en acciones).

### PROMPT 9 — Aprobación semanal y generación de materiales
**Objetivo:** Flujo de aprobación semana por semana dentro del planificador.  
**Archivos:** Componentes del planificador, acciones de generación por semana.  
**Dependencia:** Requiere PROMPT 8.

### PROMPT 10 — QA global costos/créditos
**Objetivo:** Auditoría completa del sistema, revisión de costos reales vs catálogo, ajustes.  
**Archivos:** Ninguno nuevo; solo ajustes calibrados.  
**Incluye:** Comparar créditos gastados vs costo real Gemini, calibrar catálogo.  
**Dependencia:** Requiere todos los prompts anteriores en producción con datos reales.

---

## PARTE 10 — SEGURIDAD

- Sin `.env.local` trackeado: ✅
- Sin `supabase/.temp/` trackeado: ✅
- Sin secretos reales en este documento: ✅
- Sin migraciones creadas: ✅
- Sin código productivo modificado: ✅
- Sin push: ✅

---

*Generado por PROMPT 1 — Auditoría y diseño Créditos IA — 2026-05-18*  
*Corregido por PROMPT 1.1 — Corrección documental — 2026-05-19*
