# Profe A+ — Backend Recargas Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_CONFIRMATION_WEEKLY_SUMMARY_REPORT.md`

---

## 1. Objetivo

Implementar el backend seguro para que las recargas de Créditos IA se apliquen automáticamente cuando MercadoPago confirme un pago aprobado. El motor `applyCreditRecharge` ya existía (PROMPT 3); este prompt lo conecta al webhook real de MP.

---

## 2. Catálogo de recargas

**Nota:** Los códigos reales en la migración difieren del diseño original.

| Campo | Diseño original | Código real en DB |
|---|---|---|
| +1.000 cr | `credits_1000` | `recharge_1000_90d` |
| +3.000 cr | `credits_3000` | `recharge_3000_90d` |
| +6.000 cr | `credits_6000` | `recharge_6000_90d` |

| Product code | Créditos | Precio | Vencimiento |
|---|---:|---:|---|
| `recharge_1000_90d` | 1.000 | $4.990 CLP | 90 días |
| `recharge_3000_90d` | 3.000 | $11.990 CLP | 90 días |
| `recharge_6000_90d` | 6.000 | $19.990 CLP | 90 días |

Fuente: `supabase/migrations/20260518000000_ai_credits_system.sql` — tabla `credit_recharge_products`.

---

## 3. Metadata MercadoPago

### Formato enviado en la Preference (checkout)

```json
{
  "kind": "ai_credit_recharge",
  "userId": "<uuid del usuario>",
  "productCode": "recharge_3000_90d"
}
```

### `external_reference` (trazabilidad)

```
ai_credit_recharge:<userId>:<productCode>:<uuid>
```

### Nota sobre snake_case

MercadoPago puede devolver las claves de `metadata` en `snake_case` en el webhook (`user_id`, `product_code`). `isCreditRechargeMetadata` y `extractRechargeMetadata` en `src/lib/ai-credit-recharges.ts` aceptan ambos formatos.

---

## 4. Webhook

**Archivo modificado:** `src/app/api/payments/webhook/route.ts`

### Flujo completo

```
POST /api/payments/webhook
  ↓ Verificar firma HMAC (MP_WEBHOOK_SECRET) — igual que antes
  ↓ Extraer notificationType + dataId — igual que antes
  ↓
  Si notificationType === "payment":
    ↓ Payment.get({ id: paymentId })       ← consulta real a MP API
    ↓ Si status !== "approved"             → { received: true } (ignorado)
    ↓ Si !isCreditRechargeMetadata(meta)   → { received: true } (ignorado)
    ↓ extractRechargeMetadata(meta)
    ↓ applyApprovedCreditRechargePayment({ paymentId, userId, productCode })
      → applyCreditRecharge (idempotente por paymentId)
    ↓ { received: true }

  Si notificationType === "preapproval" / "subscription_preapproval":
    → Flujo original de planes (sin cambios)

  Otros tipos → ignorado
```

### Manejo de errores en el bloque payment

| Error | Respuesta | Motivo |
|---|---|---|
| `CREDIT_ENGINE_UNAVAILABLE` | 503 | MP reintentará; `applyCreditRecharge` es idempotente |
| `RECHARGE_PRODUCT_NOT_FOUND` | 200 received | Reintentar no ayuda — producto inválido |
| Otros errores | 500 | MP reintentará en caso de error transitorio |

---

## 5. Idempotencia

`applyCreditRecharge` llama `profea_apply_credit_recharge` (RPC PostgreSQL con `security definer`). La RPC usa `p_payment_id` como clave de idempotencia — si el mismo `paymentId` ya fue procesado, retorna `idempotent: true` sin duplicar créditos.

El webhook puede recibir el mismo evento múltiples veces (reintentos de MP) y el resultado es siempre el mismo: un único lote de créditos en `credit_lots`.

---

## 6. Checkout backend

**Archivo creado:** `src/app/actions/ai-credit-recharges.ts`

### `createCreditRechargeCheckout(productCode)`

- Requiere usuario autenticado (Supabase session)
- Valida `productCode` contra `CREDIT_RECHARGE_CATALOG`
- Crea una `Preference` MercadoPago (pago único) con `metadata`, `external_reference` y `back_urls`
- Retorna `{ url: string }` — URL de `init_point` para redirigir al usuario
- **No aplica créditos** — eso ocurre en el webhook tras confirmación

### Diferencia con checkout de planes

| | Planes (suscripción) | Recargas (pago único) |
|---|---|---|
| API MP | `PreApproval` | `Preference` |
| Webhook event | `preapproval` | `payment` |
| Duración | Mensual recurrente | 90 días |
| Archivo checkout | `src/app/api/payments/checkout/route.ts` | `src/app/actions/ai-credit-recharges.ts` |

---

## 7. Archivos creados/modificados

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/lib/ai-credit-recharges.ts` | Nuevo helper server-only | Catalog, metadata helpers, `applyApprovedCreditRechargePayment` |
| `src/app/actions/ai-credit-recharges.ts` | Nueva server action | `createCreditRechargeCheckout` para PROMPT 7 |
| `src/app/api/payments/webhook/route.ts` | Modificado | Bloque `payment` handler; flujo `preapproval` intacto |

---

## 8. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| UI de compra de recargas | PROMPT 7 — billing page |
| QA con sandbox MP | PROMPT 10 — requiere configurar webhooks en sandbox |
| Historial de recargas en UI | PROMPT 8 |
| Selector modo ahorro/completo | Créditos mensuales; no aplica a recargas |
| Notificación en app tras recarga | PROMPT 7+ |

---

## 9. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 10. Próximo prompt

**PROMPT 7 — Billing page UI con recargas**

La server action `createCreditRechargeCheckout` ya está lista. PROMPT 7 debe:
1. Agregar una sección de recargas en `/app/billing`
2. Mostrar los 3 productos con precio y créditos
3. Llamar `createCreditRechargeCheckout(productCode)` y redirigir a la URL
4. Manejar `?mp_status=approved/failed/pending` en la URL de retorno

---

*Generado por PROMPT 6 — Backend Recargas Créditos IA — 2026-05-19*
