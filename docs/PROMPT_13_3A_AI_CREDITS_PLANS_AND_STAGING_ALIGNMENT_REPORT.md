# PROFEA A+ — PROMPT 13.3A Planes Aula/Avanza/Potencia + Runbook Créditos IA

**Fecha:** 2026-05-20  
**Rama:** `main`  
**Resultado:** ✅ Alineado — Build/Lint/TSC sin errores

---

## 1. Objetivo

Auditar y corregir la inconsistencia entre los planes legacy (`pro`/`premium` con precios
$4.990/$9.990 y límites 200/600 acciones) y los planes comerciales oficiales:

| Plan | Precio | Créditos IA/mes |
|---|---:|---:|
| Aula | $7.990 CLP | 2.000 |
| Avanza | $14.990 CLP | 6.000 |
| Potencia | $24.990 CLP | 15.000 |

Recargas oficiales (sin cambios — ya correctas en migración):

| Recarga | Precio | Créditos | Vigencia |
|---|---:|---:|---:|
| +1.000 | $4.990 CLP | 1.000 | 90 días |
| +3.000 | $11.990 CLP | 3.000 | 90 días |
| +6.000 | $19.990 CLP | 6.000 | 90 días |

---

## 2. Preflight

- **Rama:** `main`
- **Commit inicial:** `3db2422 docs: add AI credits staging activation runbook`
- **Working tree:** Limpio (solo `.claude/scheduled_tasks.lock`, no tracked)
- **Sensibles:** `.env.example` (placeholders) + doc con DATABASE_URL en nombre — ambos seguros

---

## 3. Auditoría inicial

| Elemento | Estado encontrado | Esperado | Archivo |
|---|---|---|---|
| Aula | ❌ No existía en plans.ts | $7.990 / 2.000 créditos | `src/lib/plans.ts` |
| Avanza | ❌ No existía en plans.ts | $14.990 / 6.000 créditos | `src/lib/plans.ts` |
| Potencia | ❌ No existía en plans.ts | $24.990 / 15.000 créditos | `src/lib/plans.ts` |
| Legacy `pro` | `$4.990 / 200 acciones` | solo compatibilidad → aula | `src/lib/plans.ts` |
| Legacy `premium` | `$9.990 / 600 acciones` | solo compatibilidad → potencia | `src/lib/plans.ts` |
| UI billing | Tarjetas "Pro" y "Premium" como planes comerciales finales | Aula / Avanza / Potencia | `src/app/app/billing/page.tsx` |
| UpgradePlanButton | `plan: "pro" \| "premium"` | `plan: OfficialPlanId` | `src/components/billing/upgrade-plan-button.tsx` |
| Recargas (código) | ✅ Correcto — `recharge_1000_90d / 3000 / 6000` | — | `src/lib/ai-credit-recharges.ts` |
| Plan bridge créditos | ✅ `pro→aula`, `premium→potencia` ya mapeados | — | `src/lib/ai-credits-plan-bridge.ts` |
| RPC engine (SQL) | ✅ `aula=2000, avanza=6000, potencia=15000` | — | migración 20260518001000 |
| Runbook — migraciones | ❌ Solo 4 en lista, faltaban 23 dependencias | 27 activas en orden | `docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md` |
| Runbook — SQL recargas | ❌ `product_code, credits_amount, expiration_days` | `code, credits, price_clp, expires_after_days` | mismo runbook |
| Runbook — plan usuario test | ❌ "pro o aula" | Solo planes oficiales | mismo runbook |
| Checklist QA | ❌ "pro o aula" en flujo de prueba | Solo planes oficiales | `docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md` |

---

## 4. Inconsistencias detectadas

1. **`src/lib/plans.ts`**: tenía solo `free`, `pro` ($4.990), `premium` ($9.990). Completamente desalineado con comercial.
2. **`billing/page.tsx`**: mostraba dos tarjetas "Pro" y "Premium" como planes finales.
3. **`upgrade-plan-button.tsx`**: tipado hardcodeado `"pro" | "premium"`.
4. **Runbook staging**: lista de migraciones incompleta (4 en vez de 27), sin nota sobre `set_updated_at()`, SQL con nombres de columnas inventados.
5. **Checklist QA**: referenciaba `pro o aula` como planes de test.

---

## 5. Correcciones aplicadas

| Archivo | Cambio |
|---|---|
| `src/lib/plans.ts` | Agregados `aula`, `avanza`, `potencia` con precios y créditos oficiales. `pro`/`premium` mantenidos como aliases legacy apuntando a valores de `aula`/`potencia`. Exportadas `OFFICIAL_PLAN_IDS`, `OfficialPlanId`, `LEGACY_PLAN_ID_MAP`. |
| `src/app/app/billing/page.tsx` | Reemplazadas tarjetas "Pro"/"Premium" por tres tarjetas Aula / Avanza / Potencia con `creditsMonthly` en la descripción, precios oficiales y features actualizadas. Grid cambiado a `md:grid-cols-3`. |
| `src/components/billing/upgrade-plan-button.tsx` | Tipo `plan` actualizado a `OfficialPlanId`. Helper `isSamePlan()` para compatibilidad con usuarios legacy en `isCurrentPlan`. Texto del botón: "Contratar X". |
| `docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md` | Sección 4.2: lista completa de 27 migraciones en orden. Nota crítica sobre `set_updated_at()`. Bloqueo explícito de producción. SQL de recargas con columnas reales. Consulta de verificación de créditos por plan. Sección 4.5: plan test = `aula`/`avanza`/`potencia`. Sección 9.1: texto actualizado. |
| `docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md` | Flujo de prueba usa solo planes oficiales. |
| `docs/CURRENT_PROJECT_STATUS.md` | Sección PROMPT 13.3A agregada con resumen de cambios. |

---

## 6. Planes finales

| Plan | Precio | Créditos IA/mes | Estado |
|---|---:|---:|---|
| Aula | $7.990 | 2.000 | ✅ |
| Avanza | $14.990 | 6.000 | ✅ |
| Potencia | $24.990 | 15.000 | ✅ |

---

## 7. Recargas finales

| Recarga | Precio | Créditos IA | Vigencia | Estado |
|---|---:|---:|---:|---|
| +1.000 | $4.990 | 1.000 | 90 días | ✅ Sin cambios — ya correcto |
| +3.000 | $11.990 | 3.000 | 90 días | ✅ Sin cambios — ya correcto |
| +6.000 | $19.990 | 6.000 | 90 días | ✅ Sin cambios — ya correcto |

---

## 8. Compatibilidad legacy

- `pro → aula`: ✅ En `PLANS` (precio/créditos de aula), en `LEGACY_PLAN_ID_MAP`, en `ai-credits-plan-bridge.ts`
- `premium → potencia`: ✅ En `PLANS` (precio/créditos de potencia), en `LEGACY_PLAN_ID_MAP`, en `ai-credits-plan-bridge.ts`
- `pro`/`premium` visibles en UI final: **NO** — solo Aula / Avanza / Potencia aparecen en tarjetas comerciales

---

## 9. Correcciones MercadoPago / checkout

- `src/app/api/payments/checkout/route.ts`: **Sin cambios de código.** La validación `plan in PLANS` y `plan === "free"` funciona correctamente con los nuevos plan IDs. El preapproval ahora usará `PLANS["aula"].price = 7990`, `PLANS["avanza"].price = 14990`, etc. — precios correctos automáticamente.
- Variable MercadoPago: código usa `MP_ACCESS_TOKEN` (correcto). Docs y scripts alineados en prompts anteriores.

---

## 10. Correcciones plan bridge Créditos IA

- `src/lib/ai-credits-plan-bridge.ts`: **Sin cambios.** Ya estaba correctamente alineado:
  - `aula → 2000 cr`, `avanza → 6000 cr`, `potencia → 15000 cr`
  - `pro → aula`, `premium → potencia`, `free → 0`
- `supabase/migrations/20260518001000_ai_credits_engine_functions.sql`: **Sin cambios.** RPC `profea_plan_monthly_credits` ya retorna valores correctos.

---

## 11. Correcciones runbook staging

- **Producción bloqueada:** Sí — `pajhtlpltxbaobkuxajm` documentado como prohibido
- **Staging confirmado:** `giasausvuiyuygmiriyn` — confirmar visualmente antes de ejecutar
- **Migraciones activas completas:** 27 en orden cronológico documentadas
- **`set_updated_at()` considerado:** Sí — migración 18 destacada como crítica
- **SQL recargas corregido:** `code, credits, price_clp, expires_after_days`
- **Verificación créditos por plan:** consulta `profea_plan_monthly_credits` agregada

---

## 12. Scripts QA

| Script | Cambio |
|---|---|
| `qa-ai-credits-readiness.mjs` | Sin cambios — ya verifica `pro→aula`, `premium→potencia`, product codes reales |
| `qa-ai-credits-env-check.mjs` | Sin cambios — ya usa `MP_ACCESS_TOKEN` correctamente |

---

## 13. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores / 10 warnings pre-existentes (no relacionados) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ Compiled successfully in 6.4s |

---

## 14. Seguridad

- `.env.local`: No modificado, no trackeado
- `.env`: No trackeado
- `supabase/.temp`: No existe
- Secrets hardcodeados: Ninguno
- Producción tocada: **NO**
- Migraciones remotas ejecutadas: **NO**
- Checkout real ejecutado: **NO**
- Push realizado: **NO**

---

## 15. Commit

Commit local creado tras validaciones. No push.

---

## 16. Próximo paso recomendado

Continuar **PROMPT 13.2** — ejecución guiada de las 27 migraciones en staging `giasausvuiyuygmiriyn` (Grupo 1 confirmado, pendiente desde Grupo 2). Una vez completadas las migraciones y verificado con el SQL de verificación final, proceder con configuración de variables en Vercel Preview y pruebas funcionales del runbook.
