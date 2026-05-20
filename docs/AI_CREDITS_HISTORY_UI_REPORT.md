# Profe A+ — Historial Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_RECHARGES_UI_REPORT.md`

---

## 1. Objetivo

Mostrar al profesor una vista de solo lectura de su saldo, lotes activos y movimientos de Créditos IA en `/app/billing`. No modifica ningún dato. No expone datos de otros usuarios.

---

## 2. Datos leídos

| Fuente | Datos | Via |
|---|---|---|
| `profea_get_credit_balance` RPC | balance, monthlyGrant, usedThisPeriod, periodStart, periodEnd, planType | Service client (existente) |
| `credit_lots` tabla | id, source_type, credits_granted, credits_remaining, expires_at, created_at | Service client · filtro user_id + status='active' + credits_remaining > 0 |
| `credit_ledger` tabla | id, type, amount, operation_type, source, created_at | Service client · filtro user_id + tipos de grant/refund/expire/adjustment |
| `credit_reservations` tabla | id, operation_type, estimated_credits, final_credits, resolved_at, created_at | Service client · filtro user_id + status='committed' |

### Tipos de ledger mostrados

| Tipo | Label | Monto |
|---|---|---|
| `grant_monthly` | Créditos del plan | Positivo |
| `grant_recharge` | Recarga de créditos | Positivo |
| `grant_promo` | Créditos de promoción | Positivo |
| `refund` | Devolución de créditos | Positivo |
| `expire` | Vencimiento de lote | Negativo |
| `adjustment` | Ajuste de créditos | Variable |

### Tipos de ledger excluidos

| Tipo | Razón |
|---|---|
| `reserve` | Entrada interna transitoria (una por lote consumido) |
| `commit` | Marcador con amount=0; consumo real viene de `credit_reservations` |
| `refund` con `source='commit_adjustment'` | Reembolso interno del commit — no visible al usuario |

### Consumo de IA (credit_reservations)

Las operaciones completadas se muestran una vez por operación (no por lote). Se usa `final_credits` para el costo real; fallback a `estimated_credits` si null. El monto se muestra como negativo (créditos gastados).

---

## 3. Seguridad

| Regla | Implementación |
|---|---|
| Solo datos del usuario autenticado | `user.id` obtenido de `createClient().auth.getUser()` — nunca del cliente |
| Service client filtrado | Todas las queries usan `.eq("user_id", user.id)` |
| Sin exposición de secretos | `SUPABASE_SERVICE_ROLE_KEY` solo vía `createServiceClient()` en server-only |
| Sin modificaciones | Todas las queries son SELECT únicamente |
| Sin datos de otros usuarios | Service client no bypasea filtros — filtro explícito por user_id |
| Engine unavailable → silent | Retorna `available:false, reason:"engine_unavailable"` sin error técnico |
| Sin "tokens" | Terminología: "créditos", "Créditos IA" |

---

## 4. UI en Billing

Orden de secciones en `/app/billing`:

1. Título + descripción
2. Banner `?mp_status` (si aplica)
3. Plan actual + barra de uso
4. Cards de planes Pro y Premium
5. **Recargas de Créditos IA** (`AiCreditRechargeSection`)
6. **Historial de Créditos IA** (`AiCreditHistorySection`) ← NUEVO
7. Footer

### `AiCreditHistorySection` (server component)

**Bloque 1 — Resumen:**
- Créditos disponibles
- Créditos del plan (monthly grant)
- Créditos usados este período
- Plan (Aula / Avanza / Potencia / etc.)
- Fecha de renovación (periodEnd)

**Bloque 2 — Lotes activos** (si hay):
Tabla: Origen | Restantes | Total | Vence

**Bloque 3 — Últimos movimientos:**
Tabla: Fecha | Movimiento | Créditos (coloreados: verde=ingreso, rojo=gasto)

---

## 5. Estados disponible/no disponible

| Estado | Comportamiento |
|---|---|
| `ui_disabled` | `return null` (invisible) |
| `enforcement_disabled` | `return null` (invisible) |
| `not_authenticated` | `return null` (invisible) |
| `engine_unavailable` | Card con "No disponible temporalmente" |
| `no_data` | Mensaje "Aún no tienes movimientos de Créditos IA" |
| `available:true` con datos vacíos | Muestra resumen + "Aún no hay movimientos recientes" |
| `available:true` con datos | Resumen + lotes activos + tabla de movimientos |

---

## 6. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Paginación de movimientos | PROMPT 8 cubre los últimos 20 — suficiente para MVP |
| Export CSV/PDF del historial | No pedido en PROMPT 8 |
| Historial de recargas pagadas (`credit_recharge_purchases`) | Disponible en BD, no pedido en PROMPT 8 |
| Filtros por tipo o rango de fechas | Complejidad vs. valor en MVP |
| Admin dashboard de créditos | Scope separado |

---

## 7. Validaciones

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 8. Próximo prompt

**PROMPT 9 — Grants mensuales cron**

Configurar un cron job en Vercel para ejecutar `ensureMonthlyCreditsForUser` en todos los usuarios con plan activo al inicio de cada mes. Asegurar idempotencia y logging.

O bien:

**PROMPT 10 — QA global con sandbox MercadoPago**

Probar el flujo completo: checkout de recarga → pago en sandbox → webhook → créditos aplicados → historial visible.

---

*Generado por PROMPT 8 — Historial Créditos IA — 2026-05-19*
