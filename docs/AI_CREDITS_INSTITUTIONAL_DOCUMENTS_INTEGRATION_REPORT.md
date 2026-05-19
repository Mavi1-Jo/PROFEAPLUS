# Profe A+ — Integración Créditos IA en Documentos institucionales

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_RESOURCES_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Documentos institucionales (`/app/documentos-institucionales`), usando el helper `runWithAiCredits` en la función `generateInstitutionalDocument`.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/institutional-documents.ts` | Modificado | Función `generateInstitutionalDocument` usa `runWithAiCredits` |

**No modificados:**
- `src/lib/ai-credit-guard.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- `runQualityCheckForInstitutionalDocument` — sin cambios (delega a `runQualityCheck`, que ya tiene su propio ciclo de créditos)
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `generate_institutional_document` |
| `legacyEventType` | `generate_institutional_document` |
| `mode` usado en integración inicial | `standard` |
| Créditos estimados (standard) | 250 |
| Rango (standard) | 160–350 créditos |
| Modo ahorro (catálogo) | 120 créditos — preparado, selector visual pendiente |
| Modo completo (catálogo) | 350 créditos — preparado, selector visual pendiente |
| Tier | `premium` |
| Confirmación previa (catálogo) | Sí — UI de confirmación pendiente |

Sembrado en `ai_operation_catalog` por migración `20260518000000_ai_credits_system.sql`.

El catálogo define `has_ahorro_mode: true` y `requires_confirmation: true`. En esta integración inicial se usa `mode: "standard"` fijo porque aún no existe selector visual de modo ni modal de confirmación. Cuando se implemente la UI de créditos, bastará con pasar el `mode` elegido al helper.

---

## 4. Flujo del documento

`generateInstitutionalDocument` recibe `documentType` (uno de: `utp_report`, `course_report`, `student_report`, `meeting_minutes`, `support_plan`, `alerts_followup`, `weekly_institutional_summary`, `evaluation_report`, `internal_communication`, `custom`). No hay distinción de profundidad en los inputs actuales — se usa un único `operationType` para todos los tipos.

La función llama a `getInstitutionalDocumentContext` internamente para enriquecer el prompt con datos reales del sistema (cursos, alumnos, evaluaciones, alertas, etc.). Esta recolección es **read-only** y ocurre **antes** de reservar créditos.

---

## 5. Flujo reserve/commit/refund

```
[generateInstitutionalDocument llamada]
  ↓
  Validación auth (sin cambios)
  ↓
  getInstitutionalDocumentContext() — read-only DB queries, FUERA del ciclo de créditos
  (Si falla, no hay créditos reservados)
  ↓
  Construcción del prompt con context.summary — FUERA del ciclo
  ↓
runWithAiCredits({
  operationType: "generate_institutional_document",
  legacyEventType: "generate_institutional_document",
  execute: async () => {
    aiResult = ai.models.generateContent(...) [Gemini + JSON schema estructurado]
    parsed = JSON.parse(aiResult.text)
    validRiskLevels check + riskLevel
    limitTextWithInfo(content_md) + limitTextWithInfo(teacher_notes)
    supabase.from("institutional_documents").insert(...).select("id").single()
    return saved
  }
})
  ↓
  Phase 1: estimateCredits → reserveCredits
    Si INSUFFICIENT_CREDITS → Error amigable
    Si CREDIT_ENGINE_UNAVAILABLE → fallback legacy (assertWithinPlanLimit)
    Si otro CreditError → error técnico amigable
  ↓
  Phase 2: execute() [Gemini + parse + validación + limitText + BD insert single]
    Si falla → refundCredits("generation_failed") + rethrow
  ↓
  Phase 3: commitCredits
    Si falla → intenta refundCredits + lanza error (sin reserva silenciosa)
  ↓
  return { result: saved }
  ↓
  revalidatePath (fuera del ciclo)
  return { document: inserted }
```

**Invariante garantizado:** `commitCredits` solo ocurre cuando el documento fue generado por IA Y guardado en `institutional_documents` exitosamente. El usuario nunca pierde créditos sin recibir un documento visible.

**Nota sobre context collection:** `getInstitutionalDocumentContext` (11 queries en paralelo con `Promise.allSettled`) ocurre ANTES de reservar créditos — si cualquiera de esas queries falla, no hay créditos reservados ni consumidos.

---

## 6. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → execute → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_institutional_document")` + execute + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente", sin ejecución IA |

El evento legacy `generate_institutional_document` es el mismo que usaba `consumeUsageOrThrow` antes de la integración — sin cambios en planes ni en la tabla de límites.

---

## 7. Modo ahorro / estándar / completo

El catálogo define `has_ahorro_mode: true` y `requires_confirmation: true` para `generate_institutional_document`. Los inputs actuales no distinguen profundidad o extensión del documento — todos los tipos pasan por el mismo flujo de generación. En esta integración inicial se usa `mode: "standard"` fijo.

Cuando se implemente la UI de créditos:
- Modo ahorro: 120 cr
- Modo standard: 250 cr (estimado, rango 160–350)
- Modo completo: 350 cr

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
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |
| Selector modo ahorro | UI documentos institucionales | Sin cambios |
| Confirmación previa | UI documentos institucionales | Sin cambios |

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 4.8 — Integrar créditos en Resumen semanal**

`messages.ts` ✅, `quality-checks.ts` ✅, `reinforcement.ts` ✅, `report.ts` ✅, `question-bank.ts` ✅, `resources.ts` ✅, `institutional-documents.ts` ✅. Último módulo pendiente: `weekly-summary.ts` — consultar `operationType` exacto en `ai_operation_catalog` antes de integrar.

---

*Generado por PROMPT 4.7 — Créditos IA en Documentos institucionales — 2026-05-19*
