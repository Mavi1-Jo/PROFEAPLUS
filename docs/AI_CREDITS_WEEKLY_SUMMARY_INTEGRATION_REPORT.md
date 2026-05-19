# Profe A+ — Integración Créditos IA en Resumen semanal

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_INSTITUTIONAL_DOCUMENTS_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Resumen semanal (`/app/resumen-semanal`), usando el helper `runWithAiCredits` en la función `generateWeeklySummaryNarrative`.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/weekly-summary.ts` | Modificado | Función `generateWeeklySummaryNarrative` usa `runWithAiCredits` |

**No modificados:**
- `generateWeeklySummary` — función determinista sin IA (calcula conteos, highlights, risks; hace upsert); sin `consumeUsageOrThrow`; no se toca
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `generate_weekly_summary` |
| `legacyEventType` | `generate_weekly_summary` |
| `mode` usado en integración inicial | `standard` |
| Créditos estimados (standard) | 100 |
| Rango (standard) | 80–180 créditos |
| Modo ahorro (catálogo) | 50 créditos — preparado, selector visual pendiente |
| Modo completo (catálogo) | 180 créditos — preparado, selector visual pendiente |
| Tier | `standard` |
| Confirmación previa (catálogo) | Sí — UI de confirmación pendiente |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

El catálogo define `has_ahorro_mode: true` y `requires_confirmation: true`. En esta integración inicial se usa `mode: "standard"` fijo. No existe selector de modo ni input de profundidad/extensión en los parámetros actuales (`summaryId: string`).

---

## 4. Flujo del resumen semanal

El módulo tiene **dos** funciones con roles distintos:

**`generateWeeklySummary`** (determinista, sin IA):
- Recolecta datos semanales (alertas, tareas, evaluaciones, mensajes) — 7 queries en paralelo
- Calcula conteos, highlights, risks, acciones recomendadas y `summary_text` determinista
- Hace `upsert` en `weekly_summaries`
- **Sin IA, sin `consumeUsageOrThrow`** — no se modifica

**`generateWeeklySummaryNarrative`** (IA):
- Lee el resumen existente por `summaryId` (read-only)
- Lee `style_profiles` para obtener tono (read-only)
- Llama Gemini para generar el texto narrativo
- Actualiza `narrative_text` y `narrative_generated_at` en `weekly_summaries`
- Retorna `{ narrativeText }`

Solo esta segunda función se integra con créditos.

**Corrección de bug del código original:** En el código anterior, `recordUsageEvent` (línea 420) se ejecutaba ANTES del update en BD (línea 422). Si el update fallaba, el evento quedaba registrado sin que el usuario recibiera resultado. La integración corrige esto: el update está dentro de `execute`, por lo que si falla, `refundCredits` ocurre automáticamente.

---

## 5. Flujo reserve/commit/refund

```
[generateWeeklySummaryNarrative llamada]
  ↓
  Validación auth (sin cambios)
  ↓
  Fetch summary desde weekly_summaries — read-only, FUERA del ciclo de créditos
  Fetch style_profiles — read-only, FUERA del ciclo de créditos
  Construcción del prompt con datos del resumen y styleTone — FUERA del ciclo
  ↓
runWithAiCredits({
  operationType: "generate_weekly_summary",
  legacyEventType: "generate_weekly_summary",
  execute: async () => {
    aiResult = ai.models.generateContent(...) [Gemini + JSON schema]
    parsed = JSON.parse(aiResult.text)
    text = limitTextWithInfo(parsed.narrative.trim(), DATA_LIMITS.weeklySummaryNarrative).value
    supabase.from("weekly_summaries").update({ narrative_text, narrative_generated_at, updated_at })
    return text
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy (assertWithinPlanLimit)
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [Gemini + parse + limitText + BD update]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: text }
  ↓
  revalidatePath (fuera del ciclo)
  return { narrativeText }
```

**Invariante garantizado:** `commitCredits` solo ocurre cuando el texto narrativo fue generado Y guardado en `weekly_summaries` exitosamente. El usuario nunca pierde créditos sin ver la narrativa actualizada.

---

## 6. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_weekly_summary")` + execute + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente", sin ejecución IA |

El evento legacy `generate_weekly_summary` es el mismo que usaba `consumeUsageOrThrow` antes de la integración.

---

## 7. Modo ahorro / estándar / completo

El catálogo define `has_ahorro_mode: true` y `requires_confirmation: true` para `generate_weekly_summary`. La función solo recibe `summaryId: string` — no hay input de profundidad/extensión/modo. En esta integración inicial se usa `mode: "standard"` fijo.

Cuando se implemente la UI de créditos:
- Modo ahorro: 50 cr
- Modo standard: 100 cr (estimado, rango 80–180)
- Modo completo: 180 cr

---

## 8. Errores amigables

| Situación | Mensaje visible al usuario |
|---|---|
| Sin créditos (motor activo) | "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA." |
| Límite de plan (fallback legacy) | "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan." |
| Error técnico motor | "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente." |
| IA falla | Error original de Gemini (refund automático) |
| Commit fallido + refund exitoso | "La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente." |

---

## 9. Qué NO se integró todavía

| Módulo | Estado |
|---|---|
| Webhook MP | Sin cambios |
| UI global créditos | Sin cambios |
| Selector modo ahorro | Sin cambios |
| Confirmación previa UI | Sin cambios |
| Migraciones en producción | Pendiente de aplicar |

**Etapa de integración backend completada:** todos los módulos IA de `src/app/actions/` con generación IA ahora usan el motor de Créditos IA con fallback legacy automático.

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 5 — UI global de Créditos IA**

Todos los módulos backend están integrados. Próxima etapa: barra de créditos global, modal de confirmación previa, historial de créditos y selector de modo ahorro/completo en la UI.

Módulos integrados (PROMPT 4.x completos):
- `messages.ts` ✅
- `quality-checks.ts` ✅
- `reinforcement.ts` ✅
- `report.ts` ✅
- `question-bank.ts` ✅
- `resources.ts` ✅
- `institutional-documents.ts` ✅
- `weekly-summary.ts` ✅

---

*Generado por PROMPT 4.8 — Créditos IA en Resumen semanal — 2026-05-19*
