# Profe A+ — Confirmación Créditos IA en Recursos pedagógicos

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_CONFIRMATION_QUESTION_BANK_REPORT.md`

---

## 1. Objetivo

Extender la confirmación previa de Créditos IA al módulo Recursos pedagógicos. Antes de generar un recurso con IA, el usuario ve el consumo estimado y puede confirmar o cancelar. A diferencia de los módulos anteriores, recursos tiene **dos operationTypes** según el tipo de recurso seleccionado.

---

## 2. Mapeo de operationTypes

**Función nueva:** `resolveResourceOperationType(resourceType: string): string`

```typescript
function resolveResourceOperationType(resourceType: string): string {
  return resourceType === "guide" || resourceType === "worksheet"
    ? "generate_teaching_resource_guide"
    : "generate_teaching_resource_simple";
}
```

| Tipo de recurso UI | operationType | Créditos estándar |
|---|---|---:|
| `worksheet` (Guía de trabajo) | `generate_teaching_resource_guide` | 170 cr |
| `guide` (Guía docente) | `generate_teaching_resource_guide` | 170 cr |
| `activity` (Actividad en clase) | `generate_teaching_resource_simple` | 100 cr |
| `reading` (Texto de lectura) | `generate_teaching_resource_simple` | 100 cr |
| `strategy` (Estrategia pedagógica) | `generate_teaching_resource_simple` | 100 cr |
| `other` (Otro) | `generate_teaching_resource_simple` | 100 cr |

---

## 3. Server estimate usado

**Función reutilizada:** `getAiOperationEstimateForUi(operationType)` (ya existía en `src/app/actions/ai-credits-ui.ts`)

Se llama con el `operationType` resuelto dinámicamente según el `resourceType` seleccionado en el formulario. No se creó ninguna función nueva ni se modificó el server action.

---

## 4. Componente de confirmación reutilizado

**Componente reutilizado:** `AiCreditConfirmationDialog` (ya existía en `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`)

El título y descripción del modal son **dinámicos** según el tipo de recurso:

```tsx
const isGuideType = resourceType === "guide" || resourceType === "worksheet";
const confirmationTitle = isGuideType ? "Generar Guía pedagógica" : "Generar Recurso pedagógico";
const confirmationDescription = isGuideType
  ? "La IA creará una guía docente o de trabajo completa. Revisa el consumo estimado antes de continuar."
  : "La IA creará el recurso pedagógico según los criterios seleccionados. Revisa el consumo estimado antes de continuar.";

<AiCreditConfirmationDialog
  open={confirmationOpen}
  onOpenChange={setConfirmationOpen}
  title={confirmationTitle}
  description={confirmationDescription}
  estimate={pendingEstimate}
  selectedMode="standard"
  onSelectedModeChange={() => {}}
  onConfirm={handleConfirm}
  loading={loading}
/>
```

---

## 5. Integración en Recursos pedagógicos

**Archivo modificado:** `src/components/resources/generate-resource-button.tsx`

**Estructura idéntica a banco de preguntas:**
- Componente accordion inline (no Dialog) — no hay `<form onSubmit>`
- `handleGenerate` se llama desde `<button onClick={handleGenerate}>`
- No necesita `e.preventDefault()`

**Flujo modificado:**

```
handleGenerate()
  ↓ requireAuth()
  ↓ if (!subject.trim()) → toast.error
  ↓ setLoading(true)
  ↓ resolveResourceOperationType(resourceType)
  ↓ getAiOperationEstimateForUi(operationType)
    ok: true  → setPendingEstimate + setLoading(false) + setConfirmationOpen(true)
    ok: false → doGenerate() directamente
    error     → doGenerate() directamente
  ↓
handleConfirm()
  setConfirmationOpen(false) + doGenerate()
  ↓
doGenerate()
  setLoading(true)
  generateTeachingResource({ courseId, subject, level, learningObjective, resourceType, context })
  toast.success(`Recurso "${result.resource?.title}" generado con IA`)
  setOpen(false) + router.refresh()
```

**Estado del botón "Generar recurso":** mientras se carga el estimate, muestra "Verificando..." en lugar de "Generar recurso".

---

## 6. Comportamiento con flags apagadas

| Combinación | Comportamiento |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` (default) | Sin modal, generación directa (igual que antes) |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` (default) | Sin modal, generación directa |
| Ambas activas, motor disponible | Modal aparece antes de generar |
| Ambas activas, motor no disponible | Sin modal, generación directa |
| Ambas activas, plan free | Sin modal, generación directa |
| Error inesperado en estimate | Sin modal, generación directa |

---

## 7. Modos mostrados

### generate_teaching_resource_simple (actividad, lectura, estrategia, otro)

Rango: 80–140 cr. Solo modo estándar definido en catálogo para este tipo.

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Estándar | 100 cr | Seleccionado (activo) | Fijo en `runWithAiCredits` |
| Ahorro | — | No definido en catálogo — no disponible | No aplica |
| Completo | — | No definido en catálogo — no disponible | No aplica |

### generate_teaching_resource_guide (guía docente, guía de trabajo)

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Ahorro | 80 cr | Visible, deshabilitado ("próximamente") | No soportado |
| Estándar | 170 cr | Seleccionado (activo) | Fijo en `runWithAiCredits` |
| Completo | 220 cr | Visible, deshabilitado ("próximamente") | No soportado |

---

## 8. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Confirmación en informes | PROMPT 5.4 (patrón diferente — async generator) |
| Confirmación en resumen semanal | PROMPT 5.5 |
| Selector real ahorro/completo backend | Requiere modificar `resources.ts` para aceptar `mode` |
| Recargas | PROMPT 6 |
| Historial ledger | PROMPT 8 |

---

## 9. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 10. Próximo prompt

**PROMPT 5.4 — Confirmación previa en Informes de estudiantes**

El módulo de informes usa un `async function*` (generator) dentro de `report.ts`, que no es compatible con el patrón estándar de `handleGenerate`. La confirmación debe ocurrir en el cliente antes de invocar el server action de streaming. Requiere auditar `src/components/reports/*` para entender el flujo del streaming y determinar dónde insertar la llamada a `getAiOperationEstimateForUi("generate_report_full")`. Si la UI distingue informe breve, usar `generate_report_brief`.

---

*Generado por PROMPT 5.3 — Confirmación Créditos IA en Recursos pedagógicos — 2026-05-19*
