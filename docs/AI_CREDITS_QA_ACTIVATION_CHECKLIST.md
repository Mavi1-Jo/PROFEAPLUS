> ⚠️ **HISTÓRICO / OBSOLETO (HISTORICAL / OBSOLETE)**
> Este documento es histórico y se conserva únicamente para fines de trazabilidad y auditoría.
> **Los Créditos IA están permanentemente deshabilitados en Profe A+.**
> NO reactivar flags (`AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED`), recargas, billeteras ni saldo visible.
> El modelo económico canónico y vigente es **Fair Use / Controles Server-Side** (Gratis + Profe A+ USD 22/mes).

---

# Profe A+ — QA global y activación controlada Créditos IA

**Fecha:** 2026-05-20
**Estado:** ✅ QA local completo — pendiente staging
**Script:** `node scripts/qa-ai-credits-readiness.mjs` → 88/88 PASS

---

## 1. Objetivo

Verificar exhaustivamente el sistema de Créditos IA antes de activar los feature flags en producción. El sistema está implementado con doble feature flag para control granular:

- `AI_CREDITS_UI_ENABLED` — muestra UI de créditos (barra, historial, recargas)
- `AI_CREDITS_ENFORCEMENT_ENABLED` — activa cobro real de créditos por operación IA

Ambas están en `false` por defecto. Se pueden activar independientemente.

---

## 2. Estado actual del sistema (2026-05-20)

| Componente | Estado |
|---|---|
| Migraciones BD | ✅ Creadas localmente — pendiente aplicar en staging/prod |
| Motor de créditos (`credits.ts`) | ✅ Implementado |
| Feature flags | ✅ Implementados — ambas `false` por defecto |
| Plan bridge + resolución | ✅ Corregido (PROMPT 9.1): usa `profiles.user_id` |
| `runWithAiCredits` guard | ✅ En 7 módulos IA |
| `report.ts` guard | ✅ Solo en nueva generación, no en reanudaciones |
| Confirmaciones previas UI | ✅ En todos los módulos (5 flujos) |
| Recargas MercadoPago | ✅ Checkout + webhook + idempotencia |
| Historial créditos billing | ✅ Lectura segura por usuario |
| Cron mensual endpoint | ✅ Con `CRON_SECRET` — sin activar en Vercel |
| Script QA estático | ✅ `scripts/qa-ai-credits-readiness.mjs` |

---

## 3. Validaciones automáticas

| Validación | Resultado | Fecha |
|---|---|---|
| `node scripts/qa-ai-credits-readiness.mjs` | ✅ 88/88 PASS | 2026-05-20 |
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-20 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-20 |
| `npm run build` | ✅ compilado sin errores | 2026-05-20 |

---

## 4. Validaciones manuales (pendientes — staging)

| Área | Validación |
|---|---|
| Motor BD | Aplicar migraciones en staging y verificar tablas y RPCs |
| Grant mensual | Ejecutar `ensureMonthlyCreditsForUser` con usuario de prueba con plan activo |
| Consumo créditos | Generar mensaje/recurso y verificar reserva + commit en ledger |
| Recarga sandbox | Completar flujo de pago sandbox y verificar `credit_lots` |
| Historial billing | Verificar que aparecen movimientos correctamente en `/app/billing` |
| Cron dry-run | `POST /api/cron/ai-credits/monthly-grants?dryRun=true` con `CRON_SECRET` |
| Rollback flag | Desactivar `AI_CREDITS_ENFORCEMENT_ENABLED` y verificar fallback legacy |

---

## 5. QA sandbox MercadoPago — pasos

### Prerequisitos

1. Obtener credenciales sandbox de MercadoPago (cuenta de prueba).
2. Configurar en entorno preview/staging (NO en producción):
   ```
   MERCADOPAGO_ACCESS_TOKEN=TEST-xxxx
   MP_WEBHOOK_SECRET=<secreto-sandbox>
   APP_URL=https://tu-preview.vercel.app
   AI_CREDITS_UI_ENABLED=true
   AI_CREDITS_ENFORCEMENT_ENABLED=true
   CRON_SECRET=<secreto-local>
   ```
3. Aplicar migraciones en base de datos staging.

### Flujo de prueba

1. Crear usuario test con email verificado.
2. Asignar plan `aula`, `avanza` o `potencia` en `profiles.plan` vía SQL directo en staging.
3. Llamar `ensureMonthlyCreditsForUser(userId)` y verificar:
   - `monthly_credit_grants` tiene un registro para este mes.
   - `credit_wallets` tiene saldo positivo.
   - `credit_lots` tiene un lote activo de tipo `monthly_plan`.
4. Ir a `/app/billing` → verificar sección "Créditos IA" con saldo.
5. Comprar recarga sandbox:
   - Clic en tarjeta de recarga.
   - Completar pago con tarjeta de prueba MercadoPago.
   - Verificar redirección a `/app/billing?mp_status=approved`.
6. Esperar webhook (`payment` event) — verificar:
   - `credit_lots` tiene nuevo lote tipo `recharge`.
   - `credit_ledger` tiene entrada `grant_recharge`.
   - Historial en `/app/billing` muestra la recarga.
7. Ejecutar operación IA (e.g., generar mensaje):
   - Verificar `credit_reservations` tiene entrada `committed`.
   - Verificar saldo decrementado en historial.
8. Ejecutar cron dry-run:
   ```bash
   curl -X POST https://tu-preview.vercel.app/api/cron/ai-credits/monthly-grants?dryRun=true \
     -H "Authorization: Bearer <CRON_SECRET>"
   ```
   Respuesta esperada: `{ ok: true, dryRun: true, scanned: N, granted: 0, skipped: N }`

---

## 6. Cron mensual — activación futura

Para activar el cron automático en Vercel crear `vercel.json` en raíz del proyecto:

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

Además configurar en Vercel Dashboard (Production):
- `CRON_SECRET` = string aleatorio seguro (min. 32 chars)

**No activar hasta validar el flujo completo en staging.**

---

## 7. Riesgos y mitigaciones

| Riesgo | Severidad | Mitigación |
|---|---|---|
| Migraciones no aplicadas en prod | CRÍTICO | Aplicar antes de activar cualquier flag; motor detecta schema missing y devuelve `engine_unavailable` |
| `AI_CREDITS_ENFORCEMENT_ENABLED=true` sin migraciones | CRÍTICO | Motor falla con `CREDIT_ENGINE_UNAVAILABLE`; `runWithAiCredits` cae a legacy — sin bloqueo de usuario |
| Webhook MP sin `MP_WEBHOOK_SECRET` | ALTO | Rechazará validación de firma; recargas no se aplicarán — webhook retorna 401 |
| `CRON_SECRET` no configurado | MEDIO | Endpoint retorna `500 cron_not_configured`; sin efecto en usuarios |
| Usuario sin wallet tras enforcement | MEDIO | `ensureMonthlyCreditsForUser` crea el wallet y grant en el primer acceso — idempotente |
| Doble cobro en reanudación de informe | N/A | `isNewReportGeneration` guard implementado — solo cobra en generación inicial |
| Plan `free` sin créditos | DISEÑO | `free_plan_uses_legacy`; no se bloquea al usuario — flujo legacy continúa |
| `resolveUserCreditPlan` con plan desconocido | BAJO | `PLAN_TO_CREDIT_PLAN[raw] ?? "free"` — fallback seguro a `free` |

---

## 8. Checklist local ✅

- [x] `node scripts/qa-ai-credits-readiness.mjs` → 88/88 PASS
- [x] `npm run lint` → 0 errores
- [x] `npx tsc --noEmit` → 0 errores
- [x] `npm run build` → compilado OK
- [x] Revisión manual de archivos críticos
- [x] Sin "tokens" en UI
- [x] Sin operationTypes prohibidos
- [x] `resolveUserCreditPlan` usa `profiles.user_id`
- [x] Webhook separa `payment` de `preapproval`
- [x] Cron protegido con `CRON_SECRET`

---

## 9. Checklist staging

- [ ] Aplicar migraciones en BD staging
- [ ] Configurar env vars en staging (ver sección 5)
- [ ] Activar `AI_CREDITS_UI_ENABLED=true` en staging
- [ ] Activar `AI_CREDITS_ENFORCEMENT_ENABLED=true` en staging
- [ ] Verificar barra de créditos visible
- [ ] Verificar grant mensual manual con usuario test
- [ ] Verificar consumo de créditos en al menos 2 módulos IA
- [ ] Completar flujo de recarga sandbox MercadoPago
- [ ] Verificar webhook aplica créditos
- [ ] Verificar historial en `/app/billing`
- [ ] Ejecutar cron dry-run
- [ ] Verificar logs sin errores
- [ ] Desactivar flags en staging al finalizar

---

## 10. Checklist producción controlada

- [ ] Aplicar migraciones en BD producción
- [ ] Configurar `CRON_SECRET` en Vercel production
- [ ] **NO activar** `AI_CREDITS_ENFORCEMENT_ENABLED` todavía
- [ ] Activar `AI_CREDITS_UI_ENABLED=true` (opcional — para inspección interna)
- [ ] Verificar con superadmin `former-admin@example.test`
- [ ] Activar `AI_CREDITS_ENFORCEMENT_ENABLED=true` en ventana controlada de poco tráfico
- [ ] Monitorear errores en Vercel logs durante 24h
- [ ] Verificar que usuarios legacy no son bloqueados
- [ ] Activar cron en `vercel.json` solo tras confirmación

---

## 11. Rollback

Si se detectan problemas tras activar los flags en producción:

1. **Inmediato (segundos):** Desactivar `AI_CREDITS_ENFORCEMENT_ENABLED` en Vercel Dashboard → redeploy automático.
2. **Rápido (minutos):** Desactivar también `AI_CREDITS_UI_ENABLED` para ocultar la sección de créditos.
3. **Sin revertir migraciones:** Las tablas quedan intactas — no afectan el funcionamiento legacy.
4. **Legacy continúa:** `runWithAiCredits` siempre cae a `fn()` directo cuando enforcement está off.

**No se requiere revertir código ni migraciones para un rollback de emergencia.**

---

## 12. Criterio Go / No-Go

### Go ✅ (listo para staging)

- `node scripts/qa-ai-credits-readiness.mjs` → 88/88 PASS ✅
- Build completo sin errores ✅
- Sin "tokens" en UI ✅
- `resolveUserCreditPlan` usa `profiles.user_id` ✅
- Webhook separa `payment` de `preapproval` ✅
- Idempotencia en grants y recargas ✅

### No-Go ❌ (bloquea activación en producción)

- Migraciones no aplicadas en BD destino
- Webhook sin `MP_WEBHOOK_SECRET` configurado
- `MERCADOPAGO_ACCESS_TOKEN` de sandbox en producción
- Cron sin `CRON_SECRET` configurado
- QA staging sin completar
- Cualquier fallo en `npm run build`

---

*Generado por PROMPT 10 — QA global Créditos IA — 2026-05-20*
