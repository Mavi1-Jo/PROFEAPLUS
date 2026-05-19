# Profe A+ — Integración Créditos IA en Banco de Preguntas

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_REPORTS_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Banco de Preguntas (`/app/banco-preguntas`), usando el helper `runWithAiCredits` en la función `generateQuestionBankItems`.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/question-bank.ts` | Modificado | Función `generateQuestionBankItems` usa `runWithAiCredits` |

**No modificados:**
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `generate_question_bank` |
| `legacyEventType` | `generate_question_bank` |
| `mode` usado en integración inicial | `standard` |
| Créditos estimados (standard) | 120 |
| Rango (standard) | 80–160 créditos |
| Modo ahorro (catálogo) | 60 créditos — preparado, selector visual pendiente |
| Modo completo (catálogo) | 160 créditos — preparado, selector visual pendiente |
| Tier | standard |
| Confirmación previa (catálogo) | Sí — UI de confirmación pendiente |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

El catálogo define `has_ahorro_mode: true` y `requires_confirmation: true` para `generate_question_bank`. En esta integración inicial se usa `mode: "standard"` fijo porque aún no existe selector visual de modo ni pantalla de confirmación previa en la UI. Cuando se implemente la UI de créditos, bastará con pasar el `mode` elegido al helper y mostrar el modal de confirmación.

---

## 4. Flujo reserve/commit/refund

```
[generateQuestionBankItems llamada]
  ↓
  Validación auth (sin cambios)
  ↓
  Cálculo de parámetros: count, difficulty, questionType — FUERA del ciclo de créditos
  Construcción del prompt — FUERA del ciclo de créditos (disponible via closure)
  ↓
runWithAiCredits({
  operationType: "generate_question_bank",
  legacyEventType: "generate_question_bank",
  execute: async () => {
    aiResult = ai.models.generateContent(...) [Gemini + JSON schema estructurado]
    parsed = JSON.parse(aiResult.text)
    questions = parsed.questions.slice(0, count)
    rows = questions.map(...)
    supabase.from("question_bank_items").insert(rows).select("id, question_text")
    return { inserted: inserted ?? [], count: inserted?.length ?? 0 }
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy (assertWithinPlanLimit)
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [Gemini + parse + slice + rows + BD insert múltiple]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: { inserted, count } }
  ↓
  revalidatePath (fuera del ciclo de créditos)
  return result
```

**Nota sobre inserción múltiple:** A diferencia de otros módulos que usan `.single()`, `generateQuestionBankItems` inserta un array de filas (hasta 10 preguntas). El callback `execute` retorna `{ inserted: Array<{id, question_text}>, count: number }`. La función retorna `result` directamente, manteniendo compatibilidad total con la UI existente.

**Invariante garantizado:** `commitCredits` solo ocurre cuando las preguntas fueron generadas Y guardadas en `question_bank_items` exitosamente. El usuario nunca pierde créditos sin recibir resultado visible.

---

## 5. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_question_bank")` + execute + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente", sin ejecución IA |

---

## 6. Errores amigables

| Situación | Mensaje visible al usuario |
|---|---|
| Sin créditos (motor activo) | "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA." |
| Límite de plan (fallback legacy) | "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan." |
| Error técnico motor | "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente." |
| IA falla | Error original de Gemini (refund automático) |
| Commit fallido + refund exitoso | "La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente." |

---

## 7. Qué NO se integró todavía

| Módulo | Archivo | Estado |
|---|---|---|
| Recursos pedagógicos | `src/app/actions/resources.ts` | Sin cambios |
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |
| Selector modo ahorro | UI banco de preguntas | Sin cambios |

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 4.6 — Integrar créditos en Recursos pedagógicos**

`runWithAiCredits` ya está listo. Consultar el catálogo real (`ai_operation_catalog`) para confirmar el `operationType` exacto antes de integrar `resources.ts`.

---

*Generado por PROMPT 4.5 — Créditos IA en Banco de Preguntas — 2026-05-19*
