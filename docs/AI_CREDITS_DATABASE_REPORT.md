# Profe A+ — Base de datos Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Migración creada — pendiente de aplicar en local/remoto
**Commit:** ver git log
**Documento de diseño:** `docs/AI_CREDITS_AUDIT_AND_DESIGN.md`

---

## 1. Objetivo

Crear el esquema de base de datos completo para el sistema de Créditos IA de Profe A+.
Esta migración es el fundamento de los PROMPTS 3–10 del sistema de créditos.

**Restricciones:**
- Solo se crean tablas nuevas. No se modifican tablas existentes.
- No se hace `db push` remoto.
- No se modifica código productivo ni MercadoPago.

---

## 2. Migración creada

| Archivo | Descripción |
|---|---|
| `supabase/migrations/20260518000000_ai_credits_system.sql` | Migración completa del sistema de créditos |

**Nota:** `set_updated_at()` ya existía en migraciones anteriores (`20260503000000_question_bank_resources.sql`). Se reutilizó sin redefinir.

---

## 3. Tablas creadas

| Tabla | Objetivo | RLS activo |
|---|---|---|
| `credit_wallets` | Saldo total rápido por usuario (cache de credit_lots) | ✅ |
| `credit_lots` | Lotes de créditos con vencimiento — fuente de verdad | ✅ |
| `credit_ledger` | Log inmutable de todos los movimientos de créditos | ✅ |
| `credit_reservations` | Reservas temporales durante operaciones en vuelo | ✅ |
| `ai_operation_catalog` | Catálogo de operaciones IA con créditos estimados | ✅ |
| `credit_recharge_products` | Productos de recarga one-shot | ✅ |
| `credit_recharge_purchases` | Historial de recargas completadas | ✅ |
| `monthly_credit_grants` | Log de grants mensuales por plan (guard antiduplico) | ✅ |

---

## 4. RLS detallado

| Tabla | SELECT usuario | INSERT usuario | UPDATE usuario | DELETE usuario |
|---|---|---|---|---|
| `credit_wallets` | Solo el propio | ❌ | ❌ | ❌ |
| `credit_lots` | Solo los propios | ❌ | ❌ | ❌ |
| `credit_ledger` | Solo el propio | ❌ | ❌ | ❌ |
| `credit_reservations` | Solo las propias | ❌ | ❌ | ❌ |
| `ai_operation_catalog` | Todos (activas) | ❌ | ❌ | ❌ |
| `credit_recharge_products` | Todos (activos) | ❌ | ❌ | ❌ |
| `credit_recharge_purchases` | Solo las propias | ❌ | ❌ | ❌ |
| `monthly_credit_grants` | Solo los propios | ❌ | ❌ | ❌ |

**Todas las escrituras son exclusivas del service role** vía server actions de Next.js. No existe ninguna política de INSERT/UPDATE/DELETE para usuarios normales.

---

## 5. Índices clave

| Índice | Tabla | Propósito |
|---|---|---|
| `idx_credit_wallets_user_id` | credit_wallets | Lookup rápido por usuario |
| `idx_credit_lots_user_active_expiry` | credit_lots | Saldo activo + orden FIFO |
| `idx_credit_lots_expires_at` | credit_lots | Créditos próximos a vencer |
| `idx_credit_ledger_idempotency_key` (UNIQUE) | credit_ledger | Evitar entradas duplicadas |
| `idx_credit_ledger_user_created_at` | credit_ledger | Paginación de historial |
| `idx_credit_reservations_idempotency_key` (UNIQUE) | credit_reservations | Evitar doble reserva |
| `idx_credit_reservations_expires_at` | credit_reservations | Cron de limpieza |
| `idx_credit_recharge_purchases_payment_id` (UNIQUE) | credit_recharge_purchases | Idempotencia de pagos |
| `idx_monthly_credit_grants_user_period` (UNIQUE) | monthly_credit_grants | Guard anti-doble otorgamiento |

---

## 6. Seeds: catálogo de operaciones

21 operaciones sembradas con `on conflict ... do update`:

| Operación | Módulo | Rango | Estimación | Confirmación | Modo ahorro |
|---|---|---|---:|---|---|
| `generate_message_short/task/alert` | Comunicaciones | 5–12 | 8 | No | No |
| `run_quality_check` | Comunicaciones | 8–18 | 12 | No | No |
| `generate_grading` | Evaluaciones | 10–25 | 15 | No | No |
| `generate_memory` / `generate_style` | Seguimiento/Config | 8–15 | 10 | No | No |
| `generate_reinforcement_suggestion` | Seguimiento | 30–60 | 40 | No | Sí (20cr) |
| `generate_weekly_summary` | Seguimiento | 80–180 | 100 | Sí | Sí (50cr) |
| `generate_report_brief` | Comunicaciones | 30–50 | 40 | Sí | No |
| `generate_report_full` | Comunicaciones | 70–120 | 90 | Sí | Sí (40cr) |
| `generate_question_bank` | Evaluaciones | 80–160 | 120 | Sí | Sí (60cr) |
| `generate_teaching_resource_simple` | Materiales | 80–140 | 100 | Sí | No |
| `generate_teaching_resource_guide` | Materiales | 120–220 | 170 | Sí | Sí (80cr) |
| `generate_institutional_document` | Materiales | 160–350 | 250 | Sí | Sí (120cr) |
| `generate_lesson_plan` *(futuro)* | Materiales | 40–90 | 65 | Sí | No |
| `generate_weekly_plan` *(futuro)* | Materiales | 180–350 | 265 | Sí | Sí (120cr) |
| `generate_monthly_map` *(futuro)* | Materiales | 350–700 | 525 | Sí | Sí (180cr) |
| `generate_presentation_text` *(futuro)* | Materiales | 450–800 | 625 | Sí | Sí (250cr) |
| `generate_presentation_images` *(futuro)* | Materiales | 1.200–2.400 | 1.800 | Sí | Sí (700cr) |
| `generate_monthly_full_package` *(futuro)* | Materiales | 3.000–6.000 | 4.500 | Sí | Sí (1.500cr) |

---

## 7. Seeds: productos de recarga

Precios DEFINITIVOS (PROMPT 1.1). Las recargas son más caras por crédito que los planes para mantener incentivo de upgrade.

| Código | Créditos | Precio (CLP) | Costo/crédito | Vencimiento |
|---|---:|---:|---:|---|
| `recharge_1000_90d` | 1.000 | $4.990 | ~$4,99 | 90 días |
| `recharge_3000_90d` | 3.000 | $11.990 | ~$4,00 | 90 días |
| `recharge_6000_90d` | 6.000 | $19.990 | ~$3,33 | 90 días |

**Comparativa con planes (incentivo de upgrade):**

| Plan Avanza | 6.000 cr / $14.990 | ~$2,50/cr |
|---|---|---|
| Recarga 6.000 | 6.000 cr / $19.990 | ~$3,33/cr |

El usuario que compra recargas de 6.000 recurrentemente paga un 33% más por crédito que si tuviera Plan Avanza. La UI debe señalar esto.

---

## 8. Reglas de vencimiento implementadas en BD

| Regla | Implementación |
|---|---|
| Créditos mensuales no se acumulan | Constraint + lógica en PROMPT 3: al renovar, lote anterior se cierra con `credits_remaining = 0` |
| Recargas vencen en 90 días | `expires_after_days = 90` en `credit_recharge_products`; se aplica al crear el lote |
| Consumo FIFO por vencimiento | Índice `idx_credit_lots_user_active_expiry(user_id, status, expires_at)` + regla en PROMPT 3 |
| Anti-duplicado grant mensual | `UNIQUE(user_id, period_year, period_month)` en `monthly_credit_grants` |
| Anti-duplicado pago recarga | `UNIQUE(payment_id)` en `credit_recharge_purchases` |
| Anti-duplicado ledger | `UNIQUE(idempotency_key)` en `credit_ledger` |
| Reservas expiran en 15 min | `expires_at DEFAULT now() + '15 minutes'`; cron de limpieza en PROMPT 9 |

---

## 9. Riesgos pendientes

| Riesgo | Estado | Resolución |
|---|---|---|
| Motor server-side no implementado | Pendiente | PROMPT 3: `src/lib/credits.ts` |
| Acciones IA aún usan `consumeUsageOrThrow` | Pendiente | PROMPT 4: migración gradual |
| Reservas expiradas no se limpian automáticamente | Pendiente | PROMPT 9: cron job |
| Webhook MP no otorga créditos aún | Pendiente | PROMPT 6: actualizar webhook |
| `credit_wallets` no se crea automáticamente para usuarios nuevos | Pendiente | PROMPT 3: trigger o función de inicialización |
| `profiles.plan` y `credit_wallets.plan_type` pueden desincronizarse | Pendiente | PROMPT 3: sync en función `grantMonthlyCredits` |

---

## 10. Próximo prompt

**PROMPT 3 — Motor server-side de créditos** (`src/lib/credits.ts`)

Implementar:
- `getCreditBalance(userId)` — saldo + estado del período
- `estimateCredits(operationType, mode?)` — consulta catálogo
- `reserveCredits(userId, operationType, estimatedCredits, meta)` → `reservationId`
- `commitCredits(reservationId, finalCredits, meta)` → ajuste final
- `refundCredits(reservationId, reason)` → reembolso
- `grantMonthlyCredits(userId, planType, year, month)` → grant idempotente
- `applyCreditRecharge(userId, productCode, paymentId)` → recarga con lot

**Prerequisito:** Esta migración debe estar aplicada en el ambiente de desarrollo.

---

*Generado por PROMPT 2 — Base de datos Créditos IA — 2026-05-19*
