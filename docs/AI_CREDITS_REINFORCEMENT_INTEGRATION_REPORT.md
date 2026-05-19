# Profe A+ — Integración Créditos IA en Reforzamiento

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_QUALITY_CHECKS_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Reforzamiento / Apoyo a estudiantes (`/app/reforzamiento`), usando el helper `runWithAiCredits` ya endurecido en PROMPT 4.1.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/reinforcement.ts` | Modificado | Función `generateReinforcementSuggestion` usa `runWithAiCredits` |

**No modificados:**
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios (usado internamente por el helper en fallback)
- `src/app/actions/messages.ts` — sin cambios
- `src/app/actions/quality-checks.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `generate_reinforcement_suggestion` |
| `legacyEventType` | `generate_reinforcement_suggestion` |
| `mode` | `standard` |
| Créditos estimados | 40 |
| Rango | 30–60 créditos |
| Modo ahorro disponible | 20 créditos (no activado en UI aún) |
| Modo completo disponible | 80 créditos (no activado en UI aún) |
| Tier | standard |
| Confirmación previa | No |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

---

## 4. Flujo reserve/commit/refund

```
[generateReinforcementSuggestion llamada]
  ↓
  Validación auth (sin cambios)
  ↓
  Recolección de evidencia — read-only DB queries, FUERA del ciclo de créditos
  (getReinforcementEvidence, getRelatedQuestionIds, getRelatedResourceIds)
  ↓
  Construcción del prompt — FUERA del ciclo de créditos
  ↓
runWithAiCredits({
  operationType: "generate_reinforcement_suggestion",
  legacyEventType: "generate_reinforcement_suggestion",
  execute: async () => {
    aiResult = ai.models.generateContent(...)
    parsed = JSON.parse(aiResult.text)
    summaryInfo = limitTextWithInfo(...)
    narrativeInfo = limitTextWithInfo(...)
    supabase.from("reinforcement_suggestions").insert(...).select("id, title").single()
    return saved
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [Gemini + parse + limitText + BD insert]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: saved }
  ↓
  revalidatePath (fuera del ciclo de créditos)
  return { suggestion: inserted }
```

**Nota sobre evidencia:** La recolección de evidencia pedagógica (alertas, tareas, notas) ocurre ANTES de reservar créditos. Si falla un read-only DB query, no hay créditos reservados. La reserva solo ocurre cuando todo el contexto está listo para llamar la IA.

**Invariante garantizado:** `commitCredits` solo ocurre cuando la sugerencia fue generada Y guardada en `reinforcement_suggestions` exitosamente. El usuario nunca pierde créditos sin recibir resultado visible.

---

## 5. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_reinforcement_suggestion")` + execute + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente", sin ejecución IA |

---

## 6. Modo ahorro

El catálogo de operaciones define `has_ahorro_mode: true` para `generate_reinforcement_suggestion`:
- Modo estándar: 40 créditos estimados (rango 30–60)
- Modo ahorro: 20 créditos
- Modo completo: 80 créditos

En esta integración se usa `mode: "standard"` fijo. No existe selector visual de modo en la UI actual. Cuando se implemente la UI de selección de modo, bastará con pasar el `mode` elegido al helper.

---

## 7. Errores amigables

| Situación | Mensaje visible al usuario |
|---|---|
| Sin créditos (motor activo) | "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA." |
| Límite de plan (fallback legacy) | "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan." |
| Error técnico motor | "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente." |
| IA falla | Error original de Gemini (refund automático) |
| Commit fallido + refund exitoso | "La generación terminó, pero no pudimos confirmar el uso de Créditos IA. No se descontaron créditos; intenta nuevamente." |

---

## 8. Qué NO se integró todavía

| Módulo | Archivo | Estado |
|---|---|---|
| Informes | `src/app/actions/report.ts` | Sin cambios |
| Recursos pedagógicos | `src/app/actions/resources.ts` | Sin cambios |
| Banco de preguntas | `src/app/actions/question-bank.ts` | Sin cambios |
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |
| Selector modo ahorro | UI reforzamiento | Sin cambios |

---

## 9. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 10. Próximo prompt

**PROMPT 4.4 — Integrar créditos en Informes**

`runWithAiCredits` ya está listo. Siguiente módulo de mayor costo: `src/app/actions/report.ts` (LangGraph, costoso). Usar `operationType: "generate_student_report"` (rango 80–200 cr, estimado 120, tiene modo ahorro 60 cr).

---

*Generado por PROMPT 4.3 — Créditos IA en Reforzamiento — 2026-05-19*
