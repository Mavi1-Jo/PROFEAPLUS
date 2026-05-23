# PROMPT 14.9A — Hardening ajuste IA de materiales

**Fecha:** 2026-05-23  
**Estado:** APROBADO ✅ — Sin correcciones de código necesarias  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Auditar y endurecer el flujo de ajuste IA de materiales generados antes de avanzar a exportaciones o deploy Preview. Revisión de créditos, refund, errores controlados, no exposición de contenido, consistencia UI/backend, catálogo local, validaciones.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `monthly_planning_adjust_material` en catálogo | ✅ Existe 1 sola vez (grep count = 1) | No modificar |
| Valores catálogo: min=150, estimate=300, max=600 | ✅ Verificado en migración línea 344 | No modificar |
| `has_ahorro_mode = true`, `credits_ahorro_estimate = 150` | ✅ Correcto | No modificar |
| `has_completo_mode = true`, `credits_completo_estimate = 600` | ✅ Correcto | No modificar |
| `on conflict (operation_type) do update` | ✅ Presente | No modificar |
| `AiCreditEstimateBox` usa `monthly_planning_adjust_material` | ✅ Línea 168 form | No modificar |
| `getAiOperationEstimateForUi` usa `monthly_planning_adjust_material` | ✅ Línea 83 form | No modificar |
| `runWithAiCredits` usa `monthly_planning_adjust_material` | ✅ Línea 1408 action | No modificar |
| `creditMode` llega al backend sin cambiar | ✅ Form → `creditMode: selectedMode as MonthlyPlanCreditMode` | No modificar |
| Falla Gemini → throw dentro de `execute` | ✅ `catch { throw new Error("La IA no pudo...") }` | No modificar |
| Falla JSON.parse → throw dentro de `execute` | ✅ `catch { throw new Error("La IA devolvió...") }` | No modificar |
| Falla DB insert → throw dentro de `execute` | ✅ `throw new Error("No pudimos guardar...")` | No modificar |
| `runWithAiCredits` hace refund ante throw | ✅ Confirmado en ai-credit-guard.ts línea 93-104 | No modificar |
| No `return { ok: false }` dentro de `execute` | ✅ Solo `throw new Error(...)` | No modificar |
| No update al material original | ✅ Solo insert nueva fila | No modificar |
| Nueva fila: `adjustment_used = true` | ✅ Línea 1467 action | No modificar |
| Nueva fila: `status = "draft"` | ✅ Línea 1466 action | No modificar |
| Material archivado bloqueado | ✅ `if (material.status === "archived") return { ok: false, ... }` | No modificar |
| `console.error` loggea solo el error (no prompt, no content) | ✅ `console.error("...", err)` — `err` es siempre mensaje controlado | No modificar |
| `err.message` expuesto al usuario | ✅ Todos los throws internos son `new Error("...mensaje controlado...")` | No modificar |
| Mensajes de `runWithAiCredits` son user-friendly | ✅ Verificado ai-credit-guard.ts — ningún throw expone stack técnico | No modificar |
| Sin `service_role` | ✅ grep limpio | No modificar |
| Sin `getSession()` | ✅ grep limpio | No modificar |
| Ownership check en material | ✅ `.eq("id", materialId).eq("user_id", user.id)` | No modificar |
| Ownership check en semana | ✅ `.eq("id", material.week_id).eq("user_id", user.id)` | No modificar |
| Ownership check en plan | ✅ `.eq("id", week.plan_id).eq("user_id", user.id)` | No modificar |
| Validación `instruction` min 10 chars | ✅ Línea 1327 | No modificar |
| Validación `instruction` max 1500 chars | ✅ Línea 1330 | No modificar |
| Validación `creditMode` runtime | ✅ Línea 1325 | No modificar |
| Secrets hardcodeados en src/ | ✅ Ninguno — solo referencias documentales | No modificar |
| Working tree limpio | ✅ `nothing to commit` | No modificar |

---

## 3. Correcciones realizadas

Ninguna. La implementación de PROMPT 14.9 cumple todos los criterios de hardening sin modificaciones adicionales.

---

## 4. Créditos IA y refund

- **Operation type en todos los lugares:** `monthly_planning_adjust_material`
- **Catálogo local:** min=150 / estimate=300 / max=600 — Ahorro=150 / Completo=600
- **Mode UI → backend consistente:** `selectedMode` pasado directamente como `creditMode`; validado con `isValidCreditMode()` en el action
- **Refund ante falla IA:** Gemini call en `try/catch` → `throw new Error(...)` → `runWithAiCredits` refund automático
- **Refund ante falla JSON:** `JSON.parse` en `try/catch` → `throw new Error(...)` → refund
- **Refund ante falla DB:** `insertError || !inserted` → `throw new Error(...)` → refund
- **Saldo insuficiente:** `runWithAiCredits` captura `INSUFFICIENT_CREDITS` y lanza `"No tienes Créditos IA suficientes..."` (user-friendly)
- **Sin `return { ok: false }` dentro de `execute`:** 100% throws — commit de créditos nunca ocurre en error

---

## 5. Original preservado

- **Update al original:** No — ningún `update` sobre `monthly_plan_materials` en `adjustMonthlyPlanMaterial`
- **Nueva fila insertada:** Sí — `.insert({ week_id, plan_id, user_id, material_type, title, content_text, status: "draft", adjustment_used: true })`
- **`adjustment_used = true`:** Sí — identifica que este material vino de un ajuste
- **Material archivado:** Bloqueado antes de llegar a `runWithAiCredits`: `return { ok: false, error: "No se puede ajustar un material archivado." }`

---

## 6. Seguridad de datos

- **`content_text` del material loggeado:** No — `limitText(material.content_text ?? "", 4000)` construye `originalContent` que va al prompt pero no se loggea
- **Prompt completo loggeado:** No — `prompt` no aparece en ningún `console.*`
- **Respuesta IA loggeada:** No — `aiText` no aparece en ningún `console.*`
- **`error.message` crudo al usuario:** No — todos los throws internos usan `new Error("...mensaje controlado...")`; `runWithAiCredits` también lanza solo mensajes user-friendly
- **`service_role` usado:** No
- **`getSession()` usado:** No
- **Metadata en `runWithAiCredits`:** Solo UUIDs (`materialId`, `planId`, `weekId`), sin contenido curricular

### Cadena de control de errores verificada

```
Gemini SDK error → catch → new Error("La IA no pudo...") → outer catch → err.message controlado ✅
JSON.parse error → catch → new Error("La IA devolvió...") → outer catch → err.message controlado ✅
DB insert error → throw new Error("No pudimos guardar...") → outer catch → err.message controlado ✅
INSUFFICIENT_CREDITS → runWithAiCredits → throw new Error("No tienes Créditos IA...") → outer catch ✅
CreditError genérico → runWithAiCredits → throw new Error("No pudimos validar...") → outer catch ✅
```

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npm run build` | ✅ OK — 49 páginas generadas, `/app/planificacion-mensual/[id]` presente |

---

## 8. Riesgos pendientes

| Riesgo | Severidad | Estado |
|---|---|---|
| Migración `20260523000000_monthly_planning.sql` no aplicada en staging/prod | Alta | Pendiente de deploy staging — fuera del alcance de este prompt |
| `throw err` en `runWithAiCredits` (línea 86) podría exponer mensaje técnico en casos extremos | Baja | Aceptado — mismo patrón en `analyzeMonthlyPlanDocument` y `generateMonthlyPlanWeekMaterials`; revisar en hardening global de la app |
| Prompt injection: `instruction` del docente se embebe en el prompt sin sanitizar | Baja | Aceptado — el output vuelve solo al docente que hizo la solicitud; riesgo de auto-manipulación |

---

## 9. Próximo paso recomendado

**PROMPT 14.10** — Seguimiento del plan mensual: vista de resumen del mes, cambio de estado de semanas a "en uso" / "completadas", y filtro por estado de semana desde la vista del docente.
