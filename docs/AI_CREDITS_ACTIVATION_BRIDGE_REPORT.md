# Profe A+ — Safe Activation Bridge para Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_WEEKLY_SUMMARY_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Implementar un mecanismo de activación graduada del motor de Créditos IA que permita aplicar las migraciones SQL en producción sin bloquear a los usuarios con `INSUFFICIENT_CREDITS` antes de que sus billeteras estén cargadas con créditos mensuales.

---

## 2. Archivos creados / modificados

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/lib/ai-credits-rollout.ts` | Creado | Feature flag `isAiCreditsEnforcementEnabled()` |
| `src/lib/ai-credits-plan-bridge.ts` | Creado | `resolveUserCreditPlan`, `getCurrentCreditPeriod`, `ensureMonthlyCreditsForUser` |
| `src/lib/ai-credit-guard.ts` | Modificado | Flag check + ensure de créditos al inicio de `runWithAiCredits` |
| `src/app/actions/report.ts` | Modificado | Flag check + ensure de créditos en bloque `isNewReportGeneration` |

**No modificados:**
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- `src/lib/plans.ts` — sin cambios
- Todos los módulos IA individuales (excepto `report.ts`) — sin cambios
- Webhook MercadoPago — sin cambios

---

## 3. Arquitectura del bridge

### 3.1 Feature flag (`ai-credits-rollout.ts`)

```typescript
export function isAiCreditsEnforcementEnabled(): boolean {
  return process.env.AI_CREDITS_ENFORCEMENT_ENABLED === "true";
}
```

Controlado por variable de entorno en Vercel. Default: `false` = todo el tráfico va al sistema legacy. Sin este flag, las migraciones pueden aplicarse sin riesgo de bloquear usuarios.

### 3.2 Plan bridge (`ai-credits-plan-bridge.ts`)

**Mapeo de planes** (`profiles.plan` → `CreditPlanType`):

| `profiles.plan` (live hoy) | `CreditPlanType` | Razón |
|---|---|---|
| `free` | `free` | Sin cambio |
| `pro` ($4.990) | `aula` | Tier más cercano (2.000 cr/mes) |
| `premium` ($9.990) | `potencia` | Tier más cercano (15.000 cr/mes) |
| `aula`, `avanza`, `potencia` | pass-through | Futuros planes credit-native |
| `demo`, `pilot`, `piloto`, `trial` | `demo` | Unificados en tier demo |

**Detección de admin** (en orden de prioridad):

1. `INTERNAL_ADMIN_EMAILS` — set hardcodeado `{"former-admin@example.test"}`
2. `ADMIN_EMAIL_ALLOWLIST` env var — separado por comas
3. Tabla `admin_users` — fuente canónica de DB

Admins resuelven siempre a `planType: "admin"` independientemente de `profiles.plan`.

**`getCurrentCreditPeriod(now?)`:** Límites de mes calendario. Puede alinearse al ciclo de billing en el futuro sin cambios de interfaz.

**`ensureMonthlyCreditsForUser(userId)`:** Idempotente. Otorga créditos mensuales antes de cada operación IA. Retorna `ok: false` cuando el tráfico debe ir al legacy:
- Flag deshabilitado → `reason: "enforcement_disabled"`
- Plan `free` → `reason: "free_plan_uses_legacy"` (protección durante rollout)
- Motor no disponible → `reason: "CREDIT_ENGINE_UNAVAILABLE"`
- Resolución de plan fallida → `reason: "plan_resolution_failed"`
- Grant fallido → `reason: "grant_failed"`

---

## 4. Flujo unificado (ai-credit-guard.ts)

```
runWithAiCredits llamada
  ↓
  isAiCreditsEnforcementEnabled() === false?
  → SÍ: runLegacyFallback() directamente
  → NO: continuar
  ↓
  ensureMonthlyCreditsForUser(userId)
  → ok === false (free plan / engine down / grant fail):
      runLegacyFallback() con log
  → ok === true:
      Phase 1: estimateCredits → reserveCredits
      Phase 2: execute()
      Phase 3: commitCredits / refundCredits
```

---

## 5. Flujo en report.ts (async generator)

`report.ts` no puede usar `runWithAiCredits` (incompatible con `async function*`). El flag y el ensure se aplican inline:

```
if (isNewReportGeneration) {
  if (!isAiCreditsEnforcementEnabled()) {
    → assertWithinPlanLimit → usingLegacy = true
  } else {
    ensureMonthlyCreditsForUser(userId)
    → ok === false: assertWithinPlanLimit → usingLegacy = true
    → ok === true:  estimateCredits → reserveCredits → reservationId
  }
}
```

---

## 6. Comportamiento por combinación de estado

| Condición | Resultado |
|---|---|
| Flag `false` (default) | Legacy para todos — producción-safe antes de activar |
| Flag `true`, plan `free` | Legacy — no bloquea usuarios free con INSUFFICIENT_CREDITS |
| Flag `true`, plan `pro`/`premium`/`aula`/`potencia` | Ensure mensual → motor de créditos |
| Flag `true`, plan `admin` | Ensure mensual con `planType: "admin"` → motor de créditos |
| Flag `true`, motor no disponible | Legacy — fallback automático si migración no aplicada |
| Flag `true`, grant falla | Legacy — protección ante errores transitorios |
| Flag `true`, créditos insuficientes | Error amigable "No tienes Créditos IA suficientes…" |

---

## 7. Checklist de activación en producción

En orden. **No activar antes de completar todos los pasos.**

- [ ] 1. Aplicar ambas migraciones SQL en Supabase producción:
  - `supabase/migrations/20260518000000_ai_credits_system.sql`
  - `supabase/migrations/20260518001000_ai_credits_engine_functions.sql`
- [ ] 2. Verificar que `profea_grant_monthly_credits` responde correctamente con el Service Role Key.
- [ ] 3. Hacer grant manual a todos los usuarios pagos existentes (script o admin panel).
- [ ] 4. Desplegar el código con el bridge (este commit).
- [ ] 5. Setear `AI_CREDITS_ENFORCEMENT_ENABLED=true` en Vercel → Environment Variables.
- [ ] 6. Redeploy en Vercel.
- [ ] 7. Verificar en logs que `ensureMonthlyCreditsForUser` funciona en primer request de usuario pago.
- [ ] 8. UI global de Créditos IA (PROMPT 5) — desplegada antes de comunicar a usuarios.

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 5 — UI global de Créditos IA**

Con el bridge implementado, el backend está listo para activación. Próxima etapa: barra de créditos global, modal de confirmación previa, historial de uso de créditos y selector de modo ahorro/completo en la UI.

---

*Generado por PROMPT 4.9 — Safe Activation Bridge para Créditos IA — 2026-05-19*

---

## Corrección PROMPT 9.1

- `resolveUserCreditPlan(userId)` ahora consulta `profiles.user_id`, alineado con el esquema real (`profiles` usa `user_id uuid PRIMARY KEY`, no `id`).
- Bug original: `.eq("id", userId)` siempre retornaba `null` → `rawPlan: "free"` → `ensureMonthlyCreditsForUser` retornaba `free_plan_uses_legacy` para todos los usuarios no-admin, bloqueando los grants mensuales.
- Corrección aplicada: `.eq("user_id", userId)` — 2026-05-20.
- El mapping `PLAN_TO_CREDIT_PLAN` fue ampliado con alias: `essential/basic/starter → aula`, `professional → avanza`, `power/full → potencia`.
- El job mensual ya usaba `row.user_id` correctamente — sin cambios en `ai-credits-monthly-grants.ts`.
- Esto permite que `ensureMonthlyCreditsForUser(userId)` resuelva correctamente el plan activo antes de otorgar créditos mensuales.
- El job mensual mantiene idempotencia y batch limitado.
