# PROMPT 13.5D — Selector de modo de Créditos IA integrado

**Fecha:** 2026-05-22  
**Rama:** `main`  
**Build:** ✅ | **Lint:** ✅ | **TypeScript:** ✅

---

## Objetivo

Agregar un selector compacto de modo de generación (Ahorro / Estándar / Completo) integrado en los 5 módulos con consumo de Créditos IA, de forma no invasiva y con efecto real en el costo cobrado y el prompt enviado al modelo.

---

## Archivos nuevos

| Archivo | Descripción |
|---|---|
| `src/components/ai-credits/ai-credit-mode-selector.tsx` | Selector de modo en píldoras (Ahorro / Estándar / Completo) |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/components/ai-credits/ai-credit-estimate-box.tsx` | Props `mode` + `onEstimateLoaded`; costo mostrado varía por modo |
| `src/components/ai-credits/ai-credit-confirmation-dialog.tsx` | Muestra badge de modo + costo efectivo según modo |
| `src/app/actions/question-bank.ts` | Param `creditMode`, prompt ajustado por modo |
| `src/app/actions/resources.ts` | Ídem |
| `src/app/actions/institutional-documents.ts` | Ídem |
| `src/app/actions/weekly-summary.ts` | `generateWeeklySummaryNarrative` acepta `creditMode`, prompt ajustado |
| `src/app/actions/report.ts` | 4º param `creditMode` en `runReportAgent`; afecta reserva de créditos y prompt del simple report |
| `src/components/question-bank/generate-questions-button.tsx` | Selector + estimate box conectados; modo pasado a server action |
| `src/components/resources/generate-resource-button.tsx` | Ídem; reset de modo al cambiar tipo de recurso |
| `src/components/weekly-summary/generate-weekly-summary-button.tsx` | Selector integrado; `doGenerate` llama a `generateWeeklySummaryNarrative` con modo |
| `src/components/institutional-documents/generate-institutional-document-button.tsx` | Selector integrado |
| `src/components/reports/report-wizard.tsx` | Selector en STEP 2; modo pasado como 4º param a `runReportAgent` |

---

## Diseño técnico

### `AiCreditModeSelector`

Selector en píldoras compactas. Solo muestra los modos disponibles para la operación:
- Si `hasAhorroMode=false` y `hasCompletoMode=false` → retorna `null` (invisible, solo Estándar disponible)
- Marca "rec." en Estándar cuando no está seleccionado

### `AiCreditEstimateBox` (modificado)

- Nueva prop `mode: CreditMode` (default `"standard"`)
- Nueva prop `onEstimateLoaded: (estimate) => void` — callback para notificar al padre los datos de la estimación (hasAhorroMode, hasCompletoMode, etc.) sin re-fetch
- Costo mostrado se calcula client-side desde los datos ya cargados (`ahorroEstimate` / `completoEstimate`) según el modo seleccionado → **sin re-fetch al cambiar modo**
- Usa `useLayoutEffect` para sync del ref de callback (evita error del React compiler)

### `AiCreditConfirmationDialog` (modificado)

- Muestra badge "Modo: Ahorro / Estándar / Completo"
- Muestra el costo efectivo del modo seleccionado (no siempre `creditsEstimate`)

### Flujo de datos en cada módulo

```
selectedMode (state en componente padre)
     ↓
AiCreditModeSelector (lee hasAhorro/hasCompleto de estimateData)
     ↓  onModeChange
AiCreditEstimateBox (mode prop → muestra costo del modo)
     ↓  onEstimateLoaded → setEstimateData
estimateData (hasAhorroMode, hasCompletoMode) → AiCreditModeSelector

Al confirmar:
selectedMode → doGenerate() → server action(creditMode: selectedMode)
                              → runWithAiCredits(mode: creditMode)
                              → prompt con modo suffix
```

### Soporte de modos por operación (catálogo STAGING)

| Operación | Ahorro | Estándar | Completo |
|---|---|---|---|
| `generate_question_bank` | ✅ 60 cr | ✅ 90 cr | ✅ 160 cr |
| `generate_teaching_resource_simple` | ❌ | ✅ 40 cr | ❌ → selector oculto |
| `generate_teaching_resource_guide` | ✅ 80 cr | ✅ 120 cr | ✅ 220 cr |
| `generate_weekly_summary` | ✅ 50 cr | ✅ 90 cr | ✅ 180 cr |
| `generate_report_full` | ✅ 40 cr | ✅ 90 cr | ✅ 120 cr |
| `generate_institutional_document` | ✅ 120 cr | ✅ 200 cr | ✅ 350 cr |

### Efecto en prompts

Cada server action recibe el modo y añade un sufijo al prompt:

- **Ahorro**: instrucciones para respuesta breve y concisa
- **Estándar**: sin cambio (comportamiento actual)
- **Completo**: instrucciones para respuesta detallada y exhaustiva

### Resumen semanal — flujo unificado

`GenerateWeeklySummaryButton.doGenerate` ahora:
1. Llama `generateWeeklySummary()` → crea registro en DB (sin IA)
2. Llama `generateWeeklySummaryNarrative(summaryId, selectedMode)` → genera narrativa IA con el modo elegido

El botón "Generar narrativa" en `WeeklySummaryCard` sigue funcionando para regenerar con modo estándar.

---

## Comportamiento UX

```
[Modo Ahorro] [Estándar · rec.] [Modo Completo]    ← selector (solo si hay modos disponibles)
[💰 Costo estimado: 60 cr | Saldo: 999.999 → 999.939 cr]  ← estimate box (costo cambia sin re-fetch)
[Generar ...]                                         ← botón
```

Al confirmar en el diálogo:
```
Confirmar uso de Créditos IA
Generar Banco de preguntas           [Modo: Ahorro]
┌────────────────────────────────────┐
│ Costo estimado              60 cr  │
└────────────────────────────────────┘
[Cancelar]  [Generar · 60 cr]
```

---

## Estado

| Ítem | Estado |
|---|---|
| Componente `AiCreditModeSelector` | ✅ |
| `AiCreditEstimateBox` con `mode` + `onEstimateLoaded` | ✅ |
| `AiCreditConfirmationDialog` con badge de modo | ✅ |
| Server actions con `creditMode` param + prompts ajustados | ✅ |
| Banco de preguntas integrado | ✅ |
| Recursos pedagógicos integrado (con reset al cambiar tipo) | ✅ |
| Resumen semanal integrado (genera narrativa en un paso) | ✅ |
| Documentos institucionales integrado | ✅ |
| Informe de estudiante integrado | ✅ |
| Lint 0 errores | ✅ |
| TypeScript 0 errores | ✅ |
| Build exitoso | ✅ |

---

*No se tocó Production. No se ejecutaron migraciones. No se hizo push.*
