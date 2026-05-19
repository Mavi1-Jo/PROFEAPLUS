# Profe A+ — Integración Créditos IA en Informes

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_REINFORCEMENT_INTEGRATION_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en el módulo de Informes de estudiantes (`/app/informes`), usando los primitivos del motor de créditos directamente dentro del async generator `runReportAgent`.

---

## 2. Archivo integrado

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/app/actions/report.ts` | Modificado | `runReportAgent` usa ciclo de créditos inline |

**No modificados:**
- `src/lib/ai/graph/report/*` — sin cambios (workflow, nodes, state intactos)
- `src/lib/ai-credit-guard.ts` — no aplicable (incompatible con async generators)
- `src/lib/credits.ts` — sin cambios
- `src/lib/usage.ts` — sin cambios
- Todos los demás módulos IA — sin cambios

---

## 3. Operación de créditos usada

| Campo | Valor |
|---|---|
| `operationType` | `generate_report_full` |
| `legacyEventType` | `generate_report` |
| `mode` | `standard` |
| Créditos estimados | 90 |
| Rango | 70–120 créditos |
| Modo ahorro disponible | 40 créditos (no activado en UI aún) |
| Modo completo disponible | 120 créditos (no activado en UI aún) |
| Tier | standard |
| Confirmación previa | No (por ahora) |

No existe `generate_report_brief` en el código actual — el módulo solo tiene un tipo de informe completo con fallback simple cuando LangGraph falla por infra. Se usa `generate_report_full` para ambos paths.

---

## 4. Flujo LangGraph / IA

`runReportAgent` es un **async generator** (`function*`) que:
1. Hace streaming de eventos de progreso de LangGraph
2. Puede pausar en `requires_human_approval` esperando correcciones del docente
3. Tiene un fallback simple (Gemini directo) cuando LangGraph falla por errores de infraestructura

`runWithAiCredits` (diseñado para funciones regulares) no es compatible con generators. El ciclo de créditos se implementa con los primitivos directos desde `@/lib/credits`.

---

## 5. Flujo reserve/commit/refund

```
[runReportAgent llamado]
  ↓
  Validación auth (sin cambios)
  ↓
  Credit setup — reemplaza consumeUsageOrThrow:
    estimateCredits("generate_report_full", "standard")
    reserveCredits({ userId, operationType, estimatedCredits, mode, metadata })
      Si INSUFFICIENT_CREDITS → yield error amigable, return
      Si CREDIT_ENGINE_UNAVAILABLE → assertWithinPlanLimit (fallback legacy)
        Si withinLimit=false → yield error amigable, return
        Si ok → usingLegacy=true, continuar
      Si otro CreditError → yield error técnico, return
      Si ok → reservationId guardado
  ↓
  LangGraph path (try block):
    Si session_lost → refundReportCredits("session_lost") + yield error, return
    Si invalid_input → refundReportCredits("invalid_input") + yield error, return
    LangGraph stream events... (streaming intermedios sin cobro)
    Si requires_human_approval:
      → commitReportCredits(mode="advanced_partial") [IA entregó borrador]
      → yield { status: "requires_human_approval", draft }
    Si completed:
      → commitReportCredits(mode="advanced")
      → yield { status: "completed", draft }
    return
  ↓
  Si error NO-infra (o infra pero resumiendo):
    → refundReportCredits("generation_failed")
    → yield error, return
  ↓
  Si error infra en NEW generation (infraErrorOnNewGen=true):
    → NO refund aún, fall-through al path simple
  ↓
  Simple fallback path:
    generateSimpleStudentReport(enrichedParams)
    Si éxito:
      → commitReportCredits(mode="simple")
      → yield { status: "completed", draft: { body: text } }
    Si falla:
      → refundReportCredits("generation_failed")
      → yield error
```

**Helpers privados en report.ts:**
- `commitReportCredits(userId, reservationId, usingLegacy, mode)`: commit en modo créditos o `recordUsageEvent` en legacy. Si commit falla, intenta refund (sin throw — el borrador ya fue entregado).
- `refundReportCredits(reservationId, usingLegacy, reason)`: refund silencioso con log. No-op en modo legacy.

---

## 6. Fallback legacy

| Caso | Comportamiento |
|---|---|
| Motor disponible, créditos suficientes | Flujo normal: reserve → AI → commit |
| Motor no disponible (`CREDIT_ENGINE_UNAVAILABLE`) | `assertWithinPlanLimit("generate_report")` + AI + `recordUsageEvent` |
| Sin créditos (`INSUFFICIENT_CREDITS`) | Error amigable, sin ejecución IA |
| Error técnico del motor | Error amigable "Intenta nuevamente" |

---

## 7. Modo ahorro / breve / completo

El catálogo define `has_ahorro_mode: true` para `generate_report_full`:
- Modo estándar: 90 créditos estimados
- Modo ahorro: 40 créditos
- Modo completo: 120 créditos

**No existe informe breve en el código actual.** El módulo tiene un único path de generación (LangGraph) con fallback automático a generación simple por error de infra. El `operationType` es siempre `generate_report_full`.

La integración usa `mode: "standard"` fijo. El selector de modo se añadirá cuando se implemente la UI de créditos.

---

## 8. Errores amigables

| Situación | Mensaje visible al usuario |
|---|---|
| Sin créditos (motor activo) | "No tienes Créditos IA suficientes para generar este informe. Revisa tu saldo, usa modo ahorro cuando esté disponible o recarga Créditos IA." |
| Límite de plan (fallback legacy) | "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan." |
| Error técnico motor | "No pudimos validar tus Créditos IA en este momento. Intenta nuevamente." |
| IA falla | Error mapeado por `mapReportUserError` (sin exponer códigos técnicos) |
| Session lost | "La sesión de generación expiró. Por favor inicia un nuevo informe." (refund automático) |
| Input inválido | "Datos de entrada inválidos." (refund automático) |

---

## 9. Qué NO se integró todavía

| Módulo | Archivo | Estado |
|---|---|---|
| Recursos pedagógicos | `src/app/actions/resources.ts` | Sin cambios |
| Banco de preguntas | `src/app/actions/question-bank.ts` | Sin cambios |
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |
| Selector modo ahorro | UI informes | Sin cambios |

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 4.5 — Integrar créditos en Recursos pedagógicos y Banco de preguntas**

`runWithAiCredits` ya está listo. Consultar el catálogo real (`ai_operation_catalog`) para confirmar los `operationType` exactos antes de integrar.

---

## 12. Corrección PROMPT 4.4.1 — Evitar doble cobro en reanudaciones

**Problema:** El credit setup (estimateCredits + reserveCredits + fallback legacy) corría en CADA llamada a `runReportAgent`, incluyendo reanudaciones con `humanFeedback !== undefined`. Resultado: doble reserva + doble commit en modo créditos; doble `recordUsageEvent` en modo legacy.

**Corrección:** Se agrega la bandera `const isNewReportGeneration = humanFeedback === undefined;` y el bloque de credit setup queda envuelto en `if (isNewReportGeneration) { ... }`.

```
isNewReportGeneration === true (humanFeedback === undefined):
  → reserveCredits (o assertWithinPlanLimit en legacy)
  → AI corre
  → commitReportCredits en requires_human_approval o completed
  → refundReportCredits en errores

isNewReportGeneration === false (humanFeedback !== undefined):
  → reservationId = undefined, usingLegacy = false (sin setup)
  → AI continúa en LangGraph (reanudación)
  → commitReportCredits(undefined, false, ...) → no-op (guard !reservationId)
  → refundReportCredits(undefined, false, ...) → no-op (guard !reservationId)
  → Sin cobro adicional en reanudación
```

**Invariante:** Un flujo de informe completo (generación inicial + aprobación/corrección docente) se cobra **una sola vez**, en la primera llamada que entrega el borrador útil.

**Archivos modificados en 4.4.1:** Solo `src/app/actions/report.ts` — 4 líneas añadidas (bandera + if block).

**Validaciones PROMPT 4.4.1:**

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

*Generado por PROMPT 4.4 — Créditos IA en Informes — 2026-05-19*
*Corregido por PROMPT 4.4.1 — Evitar doble cobro en reanudaciones — 2026-05-19*
