# Profe A+ — Integración Créditos IA en Revisión Pedagógica

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_MESSAGES_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Revisión Pedagógica (`/app/revision-pedagogica`), usando el helper `runWithAiCredits` ya endurecido en PROMPT 4.1.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/quality-checks.ts` | Modificado | Función `runQualityCheck` usa `runWithAiCredits` |

**No modificados:**
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios (usado internamente por el helper)
- `src/app/actions/messages.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `run_quality_check` |
| `legacyEventType` | `run_quality_check` |
| `mode` | `standard` |
| Créditos estimados | 12 |
| Rango | 8–18 créditos |
| Tier | cheap |
| Confirmación previa | No |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

---

## 4. Flujo reserve/commit/refund

```
[runQualityCheck llamada]
  ↓
  Validación auth + input (sin cambios)
  ↓
runWithAiCredits({
  operationType: "run_quality_check",
  legacyEventType: "run_quality_check",
  execute: async () => {
    aiResult = ai.models.generateContent(...)
    return JSON.parse(aiResult.text)
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [llamada Gemini + JSON.parse]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: parsed }
  ↓
  DB insert quality_checks (fuera del ciclo de créditos)
  revalidatePath
  return { check: inserted }
```

**Nota importante:** El insert a DB ocurre FUERA del callback `execute`. Si el insert falla después de un commit exitoso, los créditos ya fueron cobrados (la IA corrió exitosamente). Esto es el comportamiento correcto: el costo de la IA es independiente del éxito del guardado en DB.

---

## 5. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("run_quality_check")` + execute + `recordUsageEvent` |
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
| Reforzamiento | `src/app/actions/reinforcement.ts` | Sin cambios |
| Informes | `src/app/actions/report.ts` | Sin cambios |
| Recursos pedagógicos | `src/app/actions/resources.ts` | Sin cambios |
| Banco de preguntas | `src/app/actions/question-bank.ts` | Sin cambios |
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ 49 rutas, 0 errores | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 4.3 — Integrar créditos en reforzamiento**

`runWithAiCredits` ya está listo. Siguiente módulo de riesgo medio: `src/app/actions/reinforcement.ts`.
Usar `operationType: "generate_reinforcement_suggestion"` (rango 30–60 cr, estimado 40, tiene modo ahorro 20cr).

---

*Generado por PROMPT 4.2 — Créditos IA en Revisión Pedagógica — 2026-05-19*
