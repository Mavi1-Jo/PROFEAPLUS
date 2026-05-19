# Profe A+ — Confirmación Créditos IA en Banco de preguntas

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_CONFIRMATION_DOCUMENTS_REPORT.md`

---

## 1. Objetivo

Extender la confirmación previa de Créditos IA al módulo Banco de preguntas. Antes de generar preguntas con IA, el usuario ve el consumo estimado y puede confirmar o cancelar. Si las flags están apagadas o el motor no está disponible, el flujo es idéntico al anterior.

---

## 2. Server estimate usado

**Función reutilizada:** `getAiOperationEstimateForUi("generate_question_bank")` (ya existía en `src/app/actions/ai-credits-ui.ts`)

No se creó ninguna función nueva ni se modificó el server action.

---

## 3. Componente de confirmación reutilizado

**Componente reutilizado:** `AiCreditConfirmationDialog` (ya existía en `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`)

Props usadas:

```tsx
<AiCreditConfirmationDialog
  open={confirmationOpen}
  onOpenChange={setConfirmationOpen}
  title="Generar Banco de preguntas"
  description="La IA creará preguntas según los criterios seleccionados. Revisa el consumo estimado antes de continuar."
  estimate={pendingEstimate}
  selectedMode="standard"
  onSelectedModeChange={() => {}}
  onConfirm={handleConfirm}
  loading={loading}
/>
```

---

## 4. Integración en Banco de preguntas

**Archivo modificado:** `src/components/question-bank/generate-questions-button.tsx`

**Diferencia estructural con documentos institucionales:**
- El componente es un accordion inline (no Dialog) — no hay `<form onSubmit>`
- `handleGenerate` se llama desde `<button onClick={handleGenerate}>`
- No necesita `e.preventDefault()`

**Flujo modificado:**

```
handleGenerate()
  ↓ requireAuth()
  ↓ if (!subject.trim()) → toast.error
  ↓ setLoading(true)
  ↓ getAiOperationEstimateForUi("generate_question_bank")
    ok: true  → setPendingEstimate + setLoading(false) + setConfirmationOpen(true)
    ok: false → doGenerate() directamente
    error     → doGenerate() directamente
  ↓
handleConfirm()
  setConfirmationOpen(false) + doGenerate()
  ↓
doGenerate()
  setLoading(true)
  generateQuestionBankItems({ courseId, subject, level, learningObjective, skill, difficulty, questionType, count, context })
  toast.success(`${result.count} pregunta(s) generada(s) con IA`)
  setOpen(false) + router.refresh()
```

**Estado del botón "Generar":** mientras se carga el estimate, muestra "Verificando..." en lugar de "Generar N pregunta(s)". Cuando el modal de créditos se abre, el botón queda en estado deshabilitado (loading=false pero confirmationOpen=true, modal visible).

---

## 5. Comportamiento con flags apagadas

| Combinación | Comportamiento |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` (default) | Sin modal, generación directa (igual que antes) |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` (default) | Sin modal, generación directa |
| Ambas activas, motor disponible | Modal aparece antes de generar |
| Ambas activas, motor no disponible | Sin modal, generación directa |
| Ambas activas, plan free | Sin modal, generación directa |
| Error inesperado en estimate | Sin modal, generación directa |

---

## 6. Modos mostrados

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Ahorro | 60 cr | Visible, deshabilitado ("próximamente") | No soportado |
| Estándar | 120 cr | Seleccionado (activo) | Fijo en `runWithAiCredits` |
| Completo | 160 cr | Visible, deshabilitado ("próximamente") | No soportado |

---

## 7. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Confirmación en recursos (guía/worksheet) | PROMPT 5.3 |
| Confirmación en informes | PROMPT 5.4 |
| Confirmación en resumen semanal | PROMPT 5.5 |
| Selector real ahorro/completo backend | Requiere modificar `question-bank.ts` para aceptar `mode` |
| Recargas | PROMPT 6 |
| Historial ledger | PROMPT 8 |

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 5.3 — Confirmación previa en Recursos pedagógicos**

Operación: `generate_teaching_resource_guide` (170 cr) o `generate_teaching_resource_simple` (100 cr), según el tipo de recurso seleccionado. El banco de preguntas solo tiene un `operationType`; recursos tiene dos — habrá que mapear el tipo de recurso al operationType correcto antes de cargar el estimate.

---

*Generado por PROMPT 5.2 — Confirmación Créditos IA en Banco de preguntas — 2026-05-19*
