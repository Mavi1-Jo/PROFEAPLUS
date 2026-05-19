# Profe A+ — Motor server-side Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Motor creado y validado (PROMPT 3.1) — pendiente de integración en acciones IA
**Migración:** `supabase/migrations/20260518001000_ai_credits_engine_functions.sql`
**Wrapper:** `src/lib/credits.ts`

---

## 1. Objetivo

Implementar el motor transaccional de créditos IA como funciones RPC de PostgreSQL + wrapper TypeScript. Este motor es la capa intermedia entre las acciones IA de Next.js y las tablas de créditos creadas en PROMPT 2.

**Restricciones:**
- Solo se crea código nuevo (migración + wrapper).
- No se integra todavía en acciones IA existentes.
- No se modifica MercadoPago, usage.ts, plans.ts ni UI.

---

## 2. Migración RPC creada

| Archivo | Estado |
|---|---|
| `supabase/migrations/20260518001000_ai_credits_engine_functions.sql` | ✅ Creada |

**Nota:** Migración pendiente de aplicar en Supabase local/remoto. No se ejecutó `db push`.

---

## 3. Funciones RPC creadas

| Función | Objetivo | Seguridad | Estado |
|---|---|---|---|
| `profea_plan_monthly_credits(plan)` | Helper: créditos por plan | security definer, solo service_role | ✅ |
| `profea_ensure_credit_wallet(user_id, plan)` | Crea wallet si no existe | security definer, solo service_role | ✅ |
| `profea_grant_monthly_credits(...)` | Otorga créditos mensuales, cierra lotes anteriores | security definer, solo service_role | ✅ |
| `profea_apply_credit_recharge(...)` | Aplica recarga one-shot tras pago | security definer, solo service_role | ✅ |
| `profea_reserve_credits(...)` | Reserva créditos antes de IA (FIFO) | security definer, solo service_role | ✅ |
| `profea_commit_credits(...)` | Confirma reserva, reembolsa diferencia si < estimado | security definer, solo service_role | ✅ |
| `profea_refund_credits(...)` | Reembolsa totalmente una reserva fallida | security definer, solo service_role | ✅ |
| `profea_get_credit_balance(user_id)` | Saldo consolidado + lotes activos | security definer, solo service_role | ✅ |

**Todas las funciones:**
- `SECURITY DEFINER` + `SET search_path = public`
- `REVOKE ALL ... FROM public, anon, authenticated`
- `GRANT EXECUTE ... TO service_role`

---

## 4. Wrapper TypeScript

| Archivo | Funciones exportadas | Estado |
|---|---|---|
| `src/lib/credits.ts` | `getCreditBalance`, `estimateCredits`, `reserveCredits`, `commitCredits`, `refundCredits`, `grantMonthlyCredits`, `applyCreditRecharge`, `CreditError` | ✅ |

**Tipos exportados:**
`CreditPlanType`, `CreditMode`, `CreditBalance`, `CreditEstimate`, `CreditReservationResult`, `CreditCommitResult`, `CreditRefundResult`, `CreditGrantResult`, `CreditRechargeResult`, `CreditError`

---

## 5. Flujo de créditos

### Grant mensual
```
[Webhook MP activa/renueva plan]
  → grantMonthlyCredits({ userId, planType, periodStart, periodEnd })
  → profea_grant_monthly_credits(...)
    1. Cierra lotes mensuales de períodos anteriores (credits_remaining → 0, status → expired)
    2. Inserta ledger 'expire' por créditos perdidos
    3. Inserta monthly_credit_grants (UNIQUE guard anti-duplicado)
    4. Crea credit_lot monthly_plan con expires_at = period_end
    5. Inserta ledger 'grant_monthly'
    6. Actualiza wallet.balance, plan_type, monthly_grant, period_*
  ← { credits_granted, balance_after, lot_id, idempotent }
```

### Recarga
```
[Webhook MP pago one-shot aprobado]
  → applyCreditRecharge({ userId, productCode, paymentId })
  → profea_apply_credit_recharge(...)
    1. Verifica product activo por code
    2. Verifica idempotencia por payment_id
    3. Crea credit_lot recharge con expires_at = now() + 90 días
    4. Inserta credit_recharge_purchases (status: approved, lot_id)
    5. Inserta ledger 'grant_recharge'
    6. Actualiza wallet.balance
  ← { credits_granted, balance_after, expires_at, lot_id }
```

### Reserva → Commit / Refund
```
[Acción IA disparada]
  → reserveCredits({ userId, operationType, estimatedCredits?, mode? })
  → profea_reserve_credits(...)
    1. Valida operación en ai_operation_catalog
    2. Verifica idempotencia por idempotency_key
    3. Lockea wallet FOR UPDATE
    4. Verifica balance >= estimated
    5. Crea credit_reservation (pending)
    6. FIFO: consume lotes activos por expires_at ASC NULLS LAST
    7. Inserta ledger 'reserve' por cada lote afectado
    8. Actualiza wallet.balance -= estimated
  ← { reservation_id, balance_after, expires_at }

  [IA ejecuta...]

  Si éxito:
  → commitCredits({ reservationId, finalCredits? })
  → profea_commit_credits(...)
    1. Si final < estimated: reembolsa diferencia a lotes originales (orden inverso)
    2. Inserta ledger 'refund' por diferencia
    3. Inserta ledger 'commit' (amount=0, marcador de cierre)
    4. Actualiza wallet si hubo refund
    5. Marca reservation.status = 'committed'
  ← { final_credits, refunded, balance_after }

  Si error:
  → refundCredits({ reservationId, reason? })
  → profea_refund_credits(...)
    1. Devuelve todos los créditos a lotes originales (orden inverso)
    2. Inserta ledger 'refund' por cada lote
    3. Actualiza wallet.balance += total_refunded
    4. Marca reservation.status = 'refunded'
  ← { refunded, balance_after }
```

---

## 6. Idempotencia

| Operación | Mecanismo |
|---|---|
| Grant mensual | `UNIQUE(user_id, period_year, period_month)` en `monthly_credit_grants` |
| Recarga | `UNIQUE(payment_id)` en `credit_recharge_purchases` |
| Reserva | `p_idempotency_key` en `credit_reservations.idempotency_key` (UNIQUE) |
| Ledger | `idempotency_key` en `credit_ledger` (UNIQUE parcial) |

Si el caller no entrega `idempotencyKey`, `reserveCredits` genera uno con `crypto.randomUUID()`. Para `grantMonthlyCredits`, genera `monthly:{userId}:{planType}:{yyyy}:{mm}`.

---

## 7. FIFO por vencimiento

El consumo de lotes en `profea_reserve_credits` sigue este orden:
```sql
ORDER BY expires_at ASC NULLS LAST, created_at ASC
FOR UPDATE
```

- Los créditos con vencimiento más próximo se consumen primero.
- Los créditos sin vencimiento (`expires_at IS NULL`) se consumen al final.
- Créditos vencidos (`expires_at <= now()`) se excluyen del consumo.

El commit/refund devuelve créditos en orden **inverso** (último lot consumido primero).

---

## 8. Seguridad

- Todas las RPC son `security definer` — corren como el owner de la función (postgres), no como el caller.
- `REVOKE ALL FROM public, anon, authenticated` — ningún usuario normal puede llamar estas funciones directamente.
- `GRANT EXECUTE TO service_role` — solo el backend (Next.js server actions vía `createServiceClient()`) puede ejecutarlas.
- El wrapper usa `createServiceClient()` (SUPABASE_SERVICE_ROLE_KEY), que solo existe en el servidor.
- No hay secretos hardcodeados en ningún archivo de esta migración.

---

## 9. Qué NO se integró todavía

| Archivo | Estado |
|---|---|
| `src/app/actions/messages.ts` | Sin cambios |
| `src/app/actions/report.ts` | Sin cambios |
| `src/app/actions/resources.ts` | Sin cambios |
| `src/app/actions/question-bank.ts` | Sin cambios |
| `src/app/actions/reinforcement.ts` | Sin cambios |
| `src/app/actions/quality-checks.ts` | Sin cambios |
| `src/app/actions/institutional-documents.ts` | Sin cambios |
| `src/app/actions/weekly-summary.ts` | Sin cambios |
| `src/lib/usage.ts` | Sin cambios — sigue operativo |
| `src/lib/plans.ts` | Sin cambios |
| `src/app/api/payments/*` | Sin cambios — webhook MP sigue sin otorgar créditos |
| UI billing/billing page | Sin cambios |

Las acciones IA siguen usando `consumeUsageOrThrow`. La integración ocurre en **PROMPT 4**.

---

## 10. Próximo prompt

**PROMPT 4 — Integración en acciones IA**

Reemplazar gradualmente `consumeUsageOrThrow` + `recordUsageEvent` por:
```typescript
// Antes de IA:
const { reservationId } = await reserveCredits({ userId, operationType, mode });

// Llamada IA...

// Si éxito:
await commitCredits({ reservationId, finalCredits: estimate });

// Si error:
await refundCredits({ reservationId, reason: 'generation_failed' });
```

Orden recomendado (menor a mayor riesgo):
1. `messages.ts` — barato, frecuente, fácil de verificar
2. `quality-checks.ts` — barato, sin side effects
3. `reinforcement.ts` — medio
4. `report.ts` — costoso, LangGraph
5. `resources.ts`, `question-bank.ts`
6. `weekly-summary.ts`, `institutional-documents.ts`

---

---

## Validación PROMPT 3.1

- Build validado: ✅ `npm run build` — 0 errores, 49 rutas, 9 warnings pre-existentes.
- `"use server"` eliminado de `src/lib/credits.ts`: el wrapper no debe ser un Server Action module porque funciones como `grantMonthlyCredits` y `applyCreditRecharge` no deben ser invocables directamente desde el cliente. Reemplazado por comentario `// Server-only credit engine wrapper.`
- `server-only` no instalado en el proyecto — no se agregó la dependencia.
- `CreditRechargeResult.lotId` corregido a `string | null`: la RPC retorna `lot_id: null` en el path idempotente.
- RPC security definer / service_role-only: ✅ confirmadas las 8 funciones.
- Sin integración en acciones IA todavía.
- Sin secretos hardcodeados.

*Validado por PROMPT 3.1 — 2026-05-19*

---

## Corrección PROMPT 4.1 — credits.ts

- `CREDIT_ENGINE_UNAVAILABLE` agregado a `KNOWN_CODES`.
- `isSupabaseMissingCreditSchemaError()` helper detecta patrones de migración no aplicada en errores Supabase/PostgREST.
- `mapRpcError()` ahora retorna `CREDIT_ENGINE_UNAVAILABLE` cuando detecta tabla/función inexistente, en lugar de `CREDIT_ENGINE_ERROR` genérico.
- `estimateCredits()` distingue: tabla inexistente → `CREDIT_ENGINE_UNAVAILABLE`; PGRST116 (0 rows de `.single()`) → `INVALID_OPERATION_TYPE`; otros → `mapRpcError`.
- Esto permite que `ai-credit-guard.ts` use el código de error como señal precisa para decidir fallback vs error real.

*Actualizado por PROMPT 4.1 — 2026-05-19*
