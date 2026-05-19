# Profe A+ — Confirmación Créditos IA en Documentos institucionales

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_GLOBAL_UI_REPORT.md`

---

## 1. Objetivo

Implementar la primera confirmación previa de Créditos IA para una acción de IA cara: antes de generar un documento institucional, el usuario ve el consumo estimado en Créditos IA y puede confirmar o cancelar. Si la UI de créditos está apagada o el motor no está disponible, el flujo es idéntico al anterior (sin modal).

---

## 2. Server action de estimación

**Archivo:** `src/app/actions/ai-credits-ui.ts` (ampliado)

**Función agregada:** `getAiOperationEstimateForUi(operationType)`

**Tipo de retorno:**

```typescript
type AiOperationEstimateResult =
  | ({ ok: true } & AiOperationEstimate)
  | { ok: false; reason: "ui_disabled" | "legacy_mode" | "engine_unavailable" | "not_authenticated" | "not_found" }

type AiOperationEstimate = {
  operationType: string;
  displayName: string;
  creditsEstimate: number;   // Standard mode
  creditsMin: number;
  creditsMax: number;
  requiresConfirmation: boolean;
  hasAhorroMode: boolean;
  ahorroEstimate: number | null;
  hasCompletoMode: boolean;
  completoEstimate: number | null;
};
```

**Árbol de decisión:**

```
AI_CREDITS_UI_ENABLED !== true → { ok: false, reason: "ui_disabled" }
!user                           → { ok: false, reason: "not_authenticated" }
AI_CREDITS_ENFORCEMENT_ENABLED !== true → { ok: false, reason: "legacy_mode" }
estimateCredits(operationType, "standard") → { ok: true, ...datos del catálogo }
CreditError CREDIT_ENGINE_UNAVAILABLE   → { ok: false, reason: "engine_unavailable" }
CreditError INVALID_OPERATION_TYPE     → { ok: false, reason: "not_found" }
Error inesperado                       → { ok: false, reason: "engine_unavailable" }
```

**Garantía:** nunca lanza excepciones. Top-level try/catch siempre retorna un resultado válido.

---

## 3. Componente de confirmación

**Archivo:** `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`

Client component reusable. Se puede conectar a cualquier módulo IA en prompts futuros.

**Props:**

```typescript
interface AiCreditConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  estimate: AiOperationEstimate | null;
  selectedMode: "ahorro" | "standard" | "completo";
  onSelectedModeChange: (mode: CreditMode) => void;
  onConfirm: () => void;
  loading?: boolean;
}
```

**UI:**

- Título: "Confirmar uso de Créditos IA"
- Descripción configurable
- 3 tarjetas de modo: Ahorro / Estándar / Completo
  - Solo "Estándar" está habilitado en esta versión
  - Ahorro y Completo muestran el costo estimado como referencia + "próximamente"
- Nota informativa: los créditos solo se confirman cuando la generación es exitosa
- Botones: "Cancelar" y "Generar · {N} cr" (o "Generar con Créditos IA" si no hay estimate)
- Cuando `loading=true`, el close button desaparece y los botones están deshabilitados

**Si `estimate === null`:** el componente muestra un mensaje explicativo en lugar del selector. En la práctica, el modal no se abre si estimate es null (manejado en el botón de generación).

---

## 4. Integración en documentos institucionales

**Archivo:** `src/components/institutional-documents/generate-institutional-document-button.tsx`

**Estados nuevos añadidos:**
- `confirmationOpen: boolean` — controla si el modal de créditos está abierto
- `pendingEstimate: AiOperationEstimate | null` — el estimate cargado del server

**Flujo modificado:**

```
handleGenerate(e) — form submit
  ↓
  setLoading(true)
  ↓
  getAiOperationEstimateForUi("generate_institutional_document")
  ↓
  ok: true → setPendingEstimate + setLoading(false) + setConfirmationOpen(true)
             → espera confirmación del usuario
  ok: false → doGenerate() directamente (comportamiento anterior)
  error     → doGenerate() directamente (comportamiento anterior)
  ↓
handleConfirm() — usuario confirma en dialog de créditos
  setConfirmationOpen(false)
  doGenerate()
  ↓
doGenerate()
  setLoading(true)
  generateInstitutionalDocument({ documentType, courseId, objective, audience, additionalContext })
  toast.success / toast.error
  router.refresh()
```

**Durante carga del estimate:** el botón "Generar Documento" del form muestra spinner + "Verificando...".

**Operación de créditos usada:** `generate_institutional_document` (250 cr standard, rango 160–350 cr).

---

## 5. Comportamiento con flags apagadas

| Combinación de flags | Comportamiento |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` (default) | Sin modal, generación directa (igual que antes de este PR) |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` (default) | Sin modal, generación directa |
| Ambas activas, motor disponible | Modal de créditos aparece antes de generar |
| Ambas activas, motor no disponible | Sin modal, generación directa (engine_unavailable) |
| Ambas activas, plan free | Sin modal, generación directa (legacy_mode) |

**Garantía:** si cualquier llamada al engine falla, el modal no aparece y el usuario puede generar de todas formas. La experiencia nunca se degrada por problemas del motor de créditos.

---

## 6. Modos mostrados en el dialog

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Ahorro | 120 | Visible pero deshabilitado ("próximamente") | No soportado todavía |
| Estándar | 250 | Seleccionado (activo) | Fijo en `runWithAiCredits` |
| Completo | 350 | Visible pero deshabilitado ("próximamente") | No soportado todavía |

El backend de `institutional-documents.ts` usa `mode: "standard"` fijo en `runWithAiCredits`. No se modificó el backend en este prompt.

---

## 7. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Confirmación en otros módulos (informes, banco, recursos, resumen) | PROMPT 5.2–5.5 — mismo patrón |
| Selector real de modo ahorro/completo con efecto en backend | Requiere modificar `institutional-documents.ts` para aceptar `mode` |
| Recargas de Créditos IA | PROMPT 6 — nuevo flujo de pago |
| Historial ledger avanzado | PROMPT 8 — tabla de operaciones |

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 5.2 — Confirmación previa en Banco de Preguntas**

Mismo patrón. Operación: `generate_question_bank` (120 cr standard, ahorro 60 cr, completo 160 cr). Archivo UI a modificar: `src/components/question-bank/generate-question-bank-button.tsx` (o equivalente).

**PROMPTS 5.3–5.5:** Recursos guía, Informes, Resumen semanal.

---

*Generado por PROMPT 5.1 — Confirmación Créditos IA en Documentos institucionales — 2026-05-19*
