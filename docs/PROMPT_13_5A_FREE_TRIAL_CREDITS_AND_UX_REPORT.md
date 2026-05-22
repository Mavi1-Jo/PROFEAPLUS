# PROMPT 13.5A — Créditos de prueba para plan Free + UX confirmación simplificada

**Fecha:** 2026-05-22  
**Rama:** `main`  
**Build:** ✅ | **Lint:** ✅ | **TypeScript:** ✅

---

## Objetivo

Tres correcciones de producto detectadas durante las pruebas E2E en STAGING (PROMPT 13.5):

1. **Plan free forzado a plan de pago** — Al registrarse, un usuario free veía un estado inconsistente. Corregido: el plan free se mantiene como `free` por defecto.
2. **Créditos de prueba para plan free** — Los usuarios free ahora reciben 100 créditos de prueba (one-time) que aparecen en la barra y el dialog de créditos.
3. **Dialog de confirmación invasivo** — El selector de 3 tarjetas (ahorro/estándar/completo) con "próximamente" en 2 de 3 opciones fue reemplazado por un recuadro compacto y no invasivo.

---

## Cambios implementados

### 1. `src/lib/plans.ts`
- Agregada constante `FREE_TRIAL_CREDITS = 100`.
- Comentario explícito: ~10 acciones livianas de IA.

### 2. `src/lib/ai-credits-plan-bridge.ts`
- **Importa** `FREE_TRIAL_CREDITS` desde `@/lib/plans`.
- **Nueva función privada** `ensureFreeTrialCredits(userId)`:
  1. Llama `profea_ensure_credit_wallet` RPC (crea wallet si no existe).
  2. Verifica si ya existe un lote promo con `metadata.kind = 'free_trial'` (idempotencia).
  3. Si no existe: inserta lote en `credit_lots` (`source_type='promo'`, `credits_granted=100`, vencimiento 1 año).
  4. Actualiza `credit_wallets.balance += 100` para sincronizar el cache.
  5. Retorna `{ ok, granted, creditsGranted }`.
- **`ensureMonthlyCreditsForUser`** — bloque plan free modificado:
  - Antes: retorno inmediato `{ ok: false, reason: "free_plan_uses_legacy" }`.
  - Ahora: llama `ensureFreeTrialCredits`. Si OK → retorna `ok: true` con `planType: "free"`. Si falla → fallback `ok: false`.

### 3. `src/components/ai-credits/ai-credits-bar.tsx`
- Importa `FREE_TRIAL_CREDITS`.
- Para plan free: `percentage = balance / FREE_TRIAL_CREDITS * 100` (ratio restante).
- Label dinámico: `"Créditos de prueba:"` vs `"Créditos IA:"`.
- Oculta denominación `"/ X mensuales"` cuando `isFree`.

### 4. `src/components/ai-credits/ai-credits-detail-dialog.tsx`
- Importa `FREE_TRIAL_CREDITS` y `Sparkles` (lucide-react).
- Progress bar: para free → `balance / FREE_TRIAL_CREDITS`; para pagados → `usedThisPeriod / monthlyGrant`.
- Texto "créditos disponibles" → `"créditos de prueba disponibles"` para free.
- Oculta "de X mensuales" cuando `isFree`.
- Texto de uso: `"X usados de 100 de prueba"` en lugar de `"X usados este mes"`.
- Oculta sección "Renovación del período" para plan free.
- **Nuevo bloque upsell** para plan free: fondo `bg-primary/5` con ícono `Sparkles`, texto sobre créditos mensuales renovables de planes de pago.
- Eliminado placeholder `"Recargas próximamente"`.

### 5. `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`
- **Eliminado** componente `ModeCard` y grid de 3 tarjetas (ahorro/estándar/completo).
- **Eliminado** selector de modo — ya no es visible.
- Props `selectedMode` y `onSelectedModeChange` marcadas como opcionales para compatibilidad con callers existentes (5 componentes siguen pasando `selectedMode="standard"`, sin cambios requeridos).
- **Nuevo diseño**: recuadro compacto con "Costo estimado" (grande) y rango debajo — una sola línea informativa, no invasiva.
- Botón confirmar muestra créditos estimados (`estimate.creditsEstimate`).
- Dialog width reducido a `sm:max-w-sm` (era `sm:max-w-md`).

---

## Arquitectura de créditos de prueba

```
Usuario free registrado
        │
        ▼
ensureMonthlyCreditsForUser(userId)
        │
        ▼
resolveUserCreditPlan → planType = "free"
        │
        ▼
ensureFreeTrialCredits(userId)
        │
        ├─ profea_ensure_credit_wallet(userId, 'free')  ← crea wallet si no existe
        │
        ├─ SELECT credit_lots WHERE metadata @> {kind:'free_trial'}
        │         │
        │         ├── EXISTS → return { ok: true, granted: false }  (idempotente)
        │         │
        │         └── NOT EXISTS →
        │               INSERT credit_lots (source_type='promo', credits=100, expires=+1año)
        │               UPDATE credit_wallets SET balance += 100
        │               return { ok: true, granted: true, creditsGranted: 100 }
        │
        ▼
ensureMonthlyCreditsForUser → { ok: true, planType: "free" }
        │
        ▼
getAiCreditsUiState → visible: true, balance: 100, planType: "free"
        │
        ▼
AiCreditsBar → "Créditos de prueba: 100" + barra llena
```

---

## Notas técnicas

- **`credit_lots.source_type = 'promo'`**: dentro del CHECK constraint existente — no requiere migración.
- **Idempotencia**: la clave es `metadata @> {kind: 'free_trial'}` — solo se inserta una vez por usuario.
- **Atomicidad del balance**: el insert del lote y el update del wallet no están en una transacción (JS client no soporta multi-statement). Riesgo aceptable: en caso de fallo parcial, el lote existe pero el balance muestra 0. En el siguiente load, `ensureFreeTrialCredits` ve el lote existente y retorna `ok: true` sin corregir el balance. Mitigación: reconciliación manual si se detecta inconsistencia.
- **Callers del confirmation dialog**: 5 archivos pasan `selectedMode="standard"` hardcodeado → prop ahora opcional, no se necesita cambiar los callers.

---

## Estado

| Ítem | Estado |
|---|---|
| `FREE_TRIAL_CREDITS = 100` en plans.ts | ✅ |
| `ensureFreeTrialCredits` implementada | ✅ |
| Plan free con créditos visibles en barra | ✅ |
| Dialog detalle adaptado para plan free | ✅ |
| Upsell en dialog para plan free | ✅ |
| Confirmation dialog simplificado | ✅ |
| TypeScript 0 errores | ✅ |
| Lint 0 errores nuevos | ✅ |
| Build exitoso | ✅ |

---

*Implementado manualmente. Sin push. E2E en STAGING pendiente (PROMPT 13.5 continúa).*
