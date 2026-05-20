# Profe A+ — Confirmación Créditos IA en Resumen semanal

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_CONFIRMATION_REPORTS_REPORT.md`

---

## 1. Objetivo

Extender la confirmación previa de Créditos IA al módulo Resumen semanal. Antes de generar el resumen narrativo con IA, el usuario ve el consumo estimado y puede confirmar o cancelar. El módulo usa el patrón estándar de server action (sin streaming ni generator), lo que hace la integración idéntica a recursos pedagógicos y banco de preguntas.

Con este PROMPT, queda completada la primera capa de confirmaciones previas para todas las acciones de alto consumo de la plataforma.

---

## 2. Server estimate usado

**Función reutilizada:** `getAiOperationEstimateForUi("generate_weekly_summary")` (ya existía en `src/app/actions/ai-credits-ui.ts`)

No se modificó `ai-credits-ui.ts`.

---

## 3. Componente de confirmación reutilizado

**Componente reutilizado:** `AiCreditConfirmationDialog` (ya existía en `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`)

```tsx
<AiCreditConfirmationDialog
  open={confirmationOpen}
  onOpenChange={setConfirmationOpen}
  title="Generar resumen semanal"
  description="La IA preparará un resumen con alertas, avances y acciones sugeridas. Revisa el consumo estimado antes de continuar."
  estimate={pendingEstimate}
  selectedMode="standard"
  onSelectedModeChange={() => {}}
  onConfirm={handleConfirm}
  loading={loading}
/>
```

---

## 4. Integración en Resumen semanal

**Archivo modificado:** `src/components/weekly-summary/generate-weekly-summary-button.tsx`

**Flujo anterior:** `handleGenerate()` → `generateWeeklySummary()` directamente.

**Flujo nuevo:**

```
handleGenerate()
  ↓ requireAuth()
  ↓ setLoading(true)
  ↓ getAiOperationEstimateForUi("generate_weekly_summary")
    ok: true  → setPendingEstimate + setLoading(false) + setConfirmationOpen(true)
    ok: false → doGenerate() directamente
    error     → doGenerate() directamente
  ↓
handleConfirm()
  setConfirmationOpen(false) + doGenerate()
  ↓
doGenerate()
  setLoading(true)
  generateWeeklySummary({ weekStart, weekEnd } | undefined)
  toast.success("Resumen semanal generado")
  router.refresh()
```

**Etiqueta del botón durante carga:** `"Verificando..."` en lugar del label por defecto.

No se modificó `weekly-summary.ts` ni ningún otro archivo de backend.

---

## 5. Comportamiento con flags apagadas

| Combinación | Comportamiento |
|---|---|
| `AI_CREDITS_UI_ENABLED=false` (default) | Sin modal, generación directa (igual que antes) |
| `AI_CREDITS_ENFORCEMENT_ENABLED=false` (default) | Sin modal, generación directa |
| Ambas activas, motor disponible | Modal aparece antes de generar |
| Ambas activas, motor no disponible | Sin modal, generación directa |
| Error inesperado en estimate | Sin modal, generación directa |

---

## 6. Modos mostrados

### generate_weekly_summary

| Modo | Créditos | Estado UI | Backend |
|---|---:|---|---|
| Ahorro | 50 cr | Visible, deshabilitado ("próximamente") | No soportado en UI aún |
| Estándar | 100 cr | Seleccionado (activo) | Fijo en `runWithAiCredits` |
| Completo | 180 cr | Visible, deshabilitado ("próximamente") | No soportado en UI aún |

---

## 7. Qué NO se implementó todavía

| Pendiente | Motivo |
|---|---|
| Selector real modo ahorro/completo backend | Requiere modificar `weekly-summary.ts` para pasar `mode` a `runWithAiCredits` |
| Recargas | PROMPT 6 |
| Historial ledger | PROMPT 8 |
| QA integral de Créditos IA | PROMPT 10 |

---

## 8. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 9. Próximo prompt

**PROMPT 6 — Webhook MercadoPago para recargas de Créditos IA**

El motor de créditos ya tiene `applyCreditRecharge` listo (PROMPT 3). El webhook de MP existe en `src/app/api/payments/webhook/route.ts` pero aún no llama `applyCreditRecharge` cuando el pago es aprobado. Requiere auditar el webhook actual y conectar el ciclo de recarga.

---

*Generado por PROMPT 5.5 — Confirmación Créditos IA en Resumen semanal — 2026-05-19*
