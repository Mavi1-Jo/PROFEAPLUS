# Profe A+ — Integración Créditos IA en Recursos pedagógicos

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_QUESTION_BANK_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Recursos pedagógicos (`/app/recursos`), usando el helper `runWithAiCredits` en la función `generateTeachingResource`.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/resources.ts` | Modificado | Función `generateTeachingResource` usa `runWithAiCredits` |

**No modificados:**
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` (simple) | `generate_teaching_resource_simple` |
| `operationType` (guía) | `generate_teaching_resource_guide` |
| `legacyEventType` | `generate_teaching_resource` |
| `mode` usado en integración inicial | `standard` |
| Créditos estimados (simple, standard) | 100 |
| Rango (simple, standard) | 80–140 créditos |
| Modo ahorro (simple) | no definido en catálogo |
| Créditos estimados (guía, standard) | 170 |
| Rango (guía, standard) | 120–220 créditos |
| Modo ahorro (guía) | 80 créditos — preparado, selector visual pendiente |
| Modo completo (guía) | 220 créditos — preparado, selector visual pendiente |
| Confirmación previa (catálogo) | Sí para ambas — UI de confirmación pendiente |
| Tier | standard |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

---

## 4. Decisión simple vs guía

`generateTeachingResource` recibe `input.resourceType` con valores: `activity`, `worksheet`, `reading`, `video`, `link`, `strategy`, `guide`, `other`.

Los tipos `guide` ("guía docente") y `worksheet` ("guía de trabajo") son explícitamente guías imprimibles o materiales más elaborados → `generate_teaching_resource_guide`.

El resto de tipos son recursos simples o puntuales → `generate_teaching_resource_simple`.

```typescript
const isGuideLikeResource = resourceType === "guide" || resourceType === "worksheet";
const operationType = isGuideLikeResource
  ? "generate_teaching_resource_guide"
  : "generate_teaching_resource_simple";
```

Esta derivación es clara, directa desde inputs existentes, y no requiere cambios en la UI ni en los parámetros de la función.

Evento legacy `generate_teaching_resource` se mantiene como `legacyEventType` para ambos paths — es el evento real que usa el archivo actual y es compatible con el fallback legacy.

---

## 5. Flujo reserve/commit/refund

```
[generateTeachingResource llamada]
  ↓
  Validación auth (sin cambios)
  ↓
  Cálculo de resourceType, isGuideLikeResource, operationType — FUERA del ciclo
  Construcción del prompt — FUERA del ciclo (disponible via closure)
  ↓
runWithAiCredits({
  operationType: "generate_teaching_resource_simple" | "generate_teaching_resource_guide",
  legacyEventType: "generate_teaching_resource",
  execute: async () => {
    aiResult = ai.models.generateContent(...) [Gemini + JSON schema estructurado]
    parsed = JSON.parse(aiResult.text)
    supabase.from("teaching_resources").insert(...).select("id, title").single()
    return saved
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy (assertWithinPlanLimit)
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [Gemini + parse + BD insert single]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: saved }
  ↓
  revalidatePath (fuera del ciclo)
  return { resource: inserted }
```

**Invariante garantizado:** `commitCredits` solo ocurre cuando el recurso fue generado por IA Y guardado en `teaching_resources` exitosamente. El usuario nunca pierde créditos sin recibir un recurso visible.

---

## 6. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_teaching_resource")` + execute + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente", sin ejecución IA |

El evento legacy `generate_teaching_resource` es el mismo que usaba `consumeUsageOrThrow` antes de la integración — sin cambios en planes ni en la tabla de límites.

---

## 7. Modo ahorro / estándar / completo

El catálogo define confirmación previa (`requires_confirmation: true`) para ambas operaciones. En esta integración inicial se usa `mode: "standard"` fijo porque aún no existe selector visual de modo ni modal de confirmación en la UI. Cuando se implemente la UI de créditos:

- Para `generate_teaching_resource_simple`: solo modo standard (no tiene ahorro/completo en catálogo)
- Para `generate_teaching_resource_guide`: bastará con pasar el `mode` elegido al helper (ahorro: 80 cr, standard: 170 cr, completo: 220 cr)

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

| Módulo | Archivo | Estado |
|---|---|---|
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |
| Selector modo ahorro | UI recursos | Sin cambios |
| Confirmación previa | UI recursos | Sin cambios |

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 4.7 — Integrar créditos en Documentos institucionales**

`messages.ts` ✅, `quality-checks.ts` ✅, `reinforcement.ts` ✅, `report.ts` ✅, `question-bank.ts` ✅, `resources.ts` ✅. Siguiente: `institutional-documents.ts` — consultar `operationType` exacto en `ai_operation_catalog` antes de integrar.

---

*Generado por PROMPT 4.6 — Créditos IA en Recursos pedagógicos — 2026-05-19*
