# Profe A+ — Confirmación Créditos IA en Informes de estudiantes

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_CONFIRMATION_RESOURCES_REPORT.md`

---

## 1. Objetivo

Extender la confirmación previa de Créditos IA al módulo Informes de estudiantes. Antes de generar un informe, el usuario ve el consumo estimado y puede confirmar o cancelar. El módulo usa un flujo especial `async function*` / streaming / LangGraph, por lo que la confirmación ocurre en el cliente antes de invocar el server action.

---

## 2. Server estimate usado

**Función reutilizada:** `getAiOperationEstimateForUi(operationType)` (ya existía en `src/app/actions/ai-credits-ui.ts`)

Se llama siempre con `operationType: "generate_report_full"`. No existe tipo de informe breve en la UI actual — todos los `DOC_TYPES` (semestral, conductual, progreso, personalidad, otro) son informes completos.

---

## 3. Componente de confirmación reutilizado

**Componente reutilizado:** `AiCreditConfirmationDialog` (ya existía en `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`)

```tsx
<AiCreditConfirmationDialog
  open={confirmationOpen}
  onOpenChange={setConfirmationOpen}
  title="Generar informe de estudiante"
  description="La IA preparará un informe con evidencia y sugerencias. Revisa el consumo estimado antes de continuar."
  estimate={pendingEstimate}
  selectedMode="standard"
  onSelectedModeChange={() => {}}
  onConfirm={handleConfirm}
  loading={loading}
/>
```

---

## 4. Integración en Informes

**Archivo modificado:** `src/components/reports/report-wizard.tsx`

**Refactorización del flujo:**

La lógica de generación real fue extraída a `doGenerate()`. `handleGenerate()` ahora actúa como interceptor: intenta cargar el estimate y, si está disponible, abre el modal antes de iniciar el streaming.

```
handleGenerate()
  ↓ requireAuth()
  ↓ if (!courseId || !docType) → toast.error
  ↓ setLoading(true)
  ↓ getAiOperationEstimateForUi("generate_report_full")
    ok: true  → setPendingEstimate + setLoading(false) + setConfirmationOpen(true)
    ok: false → doGenerate() directamente
    error     → doGenerate() directamente
  ↓
handleConfirm()
  setConfirmationOpen(false) + doGenerate()
  ↓
doGenerate()
  setLoading(true) + setStep(3)
  runReportAgent(newThreadId, { courseId, studentId, docType, context })
  for await (event of stream) → streaming eventos, logs, borrador
  requires_human_approval → setAwaitingApproval(true)
  completed → setStep(5) + toast.success
```

**Estado del botón "Generar Informe":** mientras se carga el estimate, muestra "Verificando..." en lugar de "Generar Informe".

---

## 5. Streaming / async generator

`runReportAgent` es un `async function*` (generator). `runWithAiCredits` no es compatible con generators, por eso el backend usa primitivos de créditos directamente (PROMPT 4.4). La confirmación previa ocurre íntegramente en el cliente antes de invocar el server action, sin modificar `report.ts`.

El `for await` que consume el stream permanece idéntico al comportamiento anterior.

---

## 6. Nueva generación vs reanudación con feedback

| Tipo de llamada | Muestra confirmación | Razón |
|---|---|---|
| `handleGenerate()` — paso 2, generación nueva | Sí (si flags activas y motor disponible) | Es la primera llamada que inicia el gasto |
| `handleSubmitFeedback(approve)` — aprobación | No | Reanudación; el gasto ya fue comprometido en la generación inicial |
| `handleSubmitFeedback(false)` — corrección | No | Reanudación; el gasto ya fue comprometido en la generación inicial |

Esta regla es consistente con la bandera `isNewReportGeneration = humanFeedback === undefined` implementada en `report.ts` (PROMPT 4.4.1).

---

## 7. Comportamiento con flags apagadas

| Combinación | Comportamiento |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` (default) | Sin modal, generación directa (igual que antes) |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` (default) | Sin modal, generación directa |
| Ambas activas, motor disponible | Modal aparece antes de generar |
| Ambas activas, motor no disponible | Sin modal, generación directa |
| Error inesperado en estimate | Sin modal, generación directa |

---

## 8. Modos mostrados

### generate_report_full (todos los tipos de informe actuales)

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Ahorro | 40 cr | Visible, deshabilitado ("próximamente") | No soportado en UI aún |
| Estándar | 90 cr | Seleccionado (activo) | Fijo en `runReportAgent` |
| Completo | 120 cr | Visible, deshabilitado ("próximamente") | No soportado en UI aún |

No existe `generate_report_brief` en el código actual. El fallback simple de LangGraph usa el mismo `operationType: generate_report_full`.

---

## 9. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Confirmación en resumen semanal | PROMPT 5.5 |
| Selector real modo ahorro/completo backend | Requiere modificar `report.ts` para aceptar `mode` en generator |
| `generate_report_brief` | No existe tipo breve en UI actual |
| Recargas | PROMPT 6 |
| Historial ledger | PROMPT 8 |

---

## 10. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 11. Próximo prompt

**PROMPT 5.5 — Confirmación previa en Resumen semanal**

El resumen semanal usa `runWithAiCredits` estándar en `weekly-summary.ts`, patrón similar a documentos institucionales. Operación: `generate_weekly_summary` (100 cr estándar, ahorro 50 cr, completo 180 cr). Requiere auditar `src/components/*` y `src/app/app/resumen-semanal/*` para identificar el componente exacto que inicia la generación.

---

*Generado por PROMPT 5.4 — Confirmación Créditos IA en Informes — 2026-05-19*
