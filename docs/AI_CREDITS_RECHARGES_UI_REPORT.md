# Profe A+ — UI Recargas Créditos IA (Billing Page)

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_RECHARGES_BACKEND_REPORT.md`

---

## 1. Objetivo

Crear la UI segura para comprar recargas de Créditos IA en `/app/billing`. El flujo:
1. Servidor evalúa si la sección debe mostrarse (flags + motor).
2. Usuario hace clic en "Comprar" → server action crea Preference MP → redirige.
3. MercadoPago procesa el pago y redirige de vuelta a `/app/billing?mp_status=...`.
4. El webhook (PROMPT 6) aplica los créditos automáticamente.

---

## 2. Reglas de visibilidad

| Condición | Resultado |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` | Sección oculta — `available: false, reason: "ui_disabled"` |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` | Sección oculta — `available: false, reason: "enforcement_disabled"` |
| Usuario no autenticado | Sección oculta — `available: false, reason: "not_authenticated"` |
| Motor BD no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | Sección oculta — `available: false, reason: "engine_unavailable"` |
| Todos los checks pasan | Sección visible con 3 productos |

Cuando `available: false`, el componente `<AiCreditRechargeSection>` renderiza `null` (sin espacio ni placeholder visible).

---

## 3. Protección doble en `createCreditRechargeCheckout`

La server action también verifica flags + motor **antes** de crear la Preference MP. Esto impide que un atacante llame directamente la action aunque la UI esté deshabilitada.

| Guard | Acción si falla |
|---|---|
| `!isAiCreditsUiEnabled()` | Lanza `Error("La UI de Créditos IA está desactivada.")` |
| `!isAiCreditsEnforcementEnabled()` | Lanza `Error("El motor de Créditos IA no está activo...")` |
| Usuario no autenticado | Lanza `Error("No autorizado")` |
| `productCode` inválido | Lanza `Error("Producto de recarga inválido")` |
| `CREDIT_ENGINE_UNAVAILABLE` | Lanza `Error("El motor de Créditos IA no está disponible...")` |

---

## 4. Productos mostrados

| Código | Créditos | Precio | Recomendado |
|---|---:|---|---|
| `recharge_1000_90d` | 1.000 | $4.990 CLP | No |
| `recharge_3000_90d` | 3.000 | $11.990 CLP | **Sí** — borde amarillo + badge |
| `recharge_6000_90d` | 6.000 | $19.990 CLP | No |

Todos válidos por 90 días.

---

## 5. Flujo de compra

```
Usuario clic "Comprar" (recharge_3000_90d)
  → handleBuy("recharge_3000_90d")
  → loadingCode = "recharge_3000_90d" (botón: "Redirigiendo...")
  → createCreditRechargeCheckout("recharge_3000_90d") [server action]
      ↓ Guards: flags + engine check
      ↓ Preference MP creada con metadata { kind: "ai_credit_recharge", userId, productCode }
      ↓ Retorna { url: "https://www.mercadopago.cl/checkout/..." }
  → window.location.assign(url)
  → [MercadoPago checkout]
  → Retorno a /app/billing?mp_status=approved|pending|failed
```

---

## 6. Manejo de retorno MercadoPago (`?mp_status`)

| Valor | Banner | Mensaje clave |
|---|---|---|
| `approved` | Verde (✓ CheckCircle) | "Los Créditos IA serán acreditados en tu saldo en unos momentos." |
| `pending` | Amarillo (⏱ Clock) | "Recibirás los Créditos IA automáticamente cuando se confirme." |
| `failed` | Rojo (✗ XCircle) | "No se realizó ningún cargo. Puedes intentarlo nuevamente." |
| Ausente / inválido | Sin banner | — |

**Nota importante:** `approved` significa que MercadoPago procesó el pago, pero los créditos se aplican vía webhook (asíncrono). El mensaje refleja esto — no promete créditos inmediatos.

---

## 7. Archivos creados/modificados

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/ai-credit-recharges.ts` | Modificado | Agrega `CreditRechargeUiState` type + `getCreditRechargeUiState()` server function; `createCreditRechargeCheckout` endurecido con flags + engine check |
| `src/components/billing/ai-credit-recharge-section.tsx` | Nuevo | Client component — 3 tarjetas de producto, estado de carga por botón, `window.location.assign` para navegación |
| `src/app/app/billing/page.tsx` | Modificado | Agrega `searchParams` prop (Next.js 16 async), `MpStatusBanner` server component, llama `getCreditRechargeUiState()` en `Promise.all`, renderiza `<AiCreditRechargeSection>` |

---

## 8. Decisiones técnicas

### `window.location.assign(url)` en lugar de `.href = url`

El React Compiler lint (Next.js 16) lanza `react-hooks/immutability` al asignar `window.location.href` cuando `handleBuy` estaba definido **después** de un early return condicional. Solución: mover `handleBuy` antes del early return y usar `window.location.assign(url)` (método equivalente, no asignación de propiedad).

### `searchParams` como Promise (Next.js 15+)

En Next.js 15+, el prop `searchParams` de una page es una `Promise`. Se resuelve con `await Promise.all([searchParams, getCreditRechargeUiState(), createClient()])` para máxima paralelización.

### `getCreditRechargeUiState()` nunca lanza

Mismo patrón que `getAiCreditsUiState()` — tiene un try/catch exterior que retorna `{ available: false }` en cualquier error inesperado. Nunca rompe el layout de billing.

---

## 9. Lo que NO aplica a recargas

| Item | Motivo |
|---|---|
| Selector Ahorro/Completo | Recargas son pagos únicos, no tienen modos IA |
| Modal de confirmación de créditos | El flujo ya requiere pago real con MP — confirmación implícita |
| `AiCreditConfirmationDialog` | Solo para consumo de créditos, no para compra |

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 8 — Historial de Créditos IA**

Mostrar al usuario su historial de consumo y recargas:
- Tabla de movimientos del `credit_ledger`
- Lotes activos con fecha de vencimiento
- Agrupación mensual

---

*Generado por PROMPT 7 — UI Recargas Créditos IA — 2026-05-19*
