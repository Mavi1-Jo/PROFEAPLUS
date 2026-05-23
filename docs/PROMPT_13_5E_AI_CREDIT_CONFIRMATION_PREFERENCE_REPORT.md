# PROMPT 13.5E — AI Credit Confirmation Preference Report

**Fecha:** 2026-05-22  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## Resumen ejecutivo

Se implementó una preferencia de usuario persistente que controla si aparece o no el modal de confirmación de créditos IA antes de cada generación. Por defecto está **activada** (seguro). Cuando está desactivada, la generación ocurre directamente sin modal (los créditos siguen descontándose y el balance se sigue verificando en backend).

---

## Archivos creados

### `src/hooks/use-ai-credit-confirmation-preference.ts`
Hook `useSyncExternalStore` que lee/escribe en `localStorage` bajo la clave `profea.aiCredits.confirmBeforeGenerate`.

- Default: `true` (confirmar siempre)
- SSR-safe: server snapshot retorna `true`
- Sin setState en efectos: cumple la regla `react-hooks/set-state-in-effect`
- Multi-instancia: `emitChange()` notifica a todos los consumidores del hook en la misma tab
- Cross-tab: suscripción al evento nativo `storage`

### `src/components/ai-credits/ai-credit-confirmation-preference.tsx`
Toggle switch compacto:
- Label: "Confirmar antes de generar"
- Descripción contextual diferente para checked/unchecked
- `role="switch"` + `aria-checked` para accesibilidad
- Sin dependencia de componente Switch de shadcn (no existe en el proyecto)

---

## Archivos modificados

### `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`
- Nuevo prop `onDisableConfirmation?: () => void`
- Checkbox interno "No volver a mostrar esta confirmación" (solo cuando prop provisto)
- `handleConfirm`: llama `onDisableConfirmation()` si checkbox activo, luego `onConfirm()`
- `handleCancel`: resetea `disableFuture` a false

### 5 módulos de generación

| Módulo | Archivo |
|--------|---------|
| Banco de preguntas | `src/components/question-bank/generate-questions-button.tsx` |
| Recursos pedagógicos | `src/components/resources/generate-resource-button.tsx` |
| Resumen semanal | `src/components/weekly-summary/generate-weekly-summary-button.tsx` |
| Documentos institucionales | `src/components/institutional-documents/generate-institutional-document-button.tsx` |
| Informes de alumnos | `src/components/reports/report-wizard.tsx` |

Cambios aplicados en cada módulo:
1. Import `useAiCreditConfirmationPreference` + `AiCreditConfirmationPreference`
2. `const { confirmBeforeGenerate, setConfirmBeforeGenerate } = useAiCreditConfirmationPreference()`
3. `if (estimateResult.ok)` → `if (estimateResult.ok && confirmBeforeGenerate)`
4. `onDisableConfirmation={() => setConfirmBeforeGenerate(false)}` en `AiCreditConfirmationDialog`
5. `<AiCreditConfirmationPreference checked={confirmBeforeGenerate} onChange={setConfirmBeforeGenerate} />` entre AiCreditEstimateBox y el botón

---

## Decisión de persistencia: localStorage vs DB

**localStorage elegido** por:
- Sin migración remota requerida (prohibida en esta fase)
- Preferencia de UX por dispositivo (aceptable semánticamente)
- Consistente con patrón sidebar (`nav_expanded` en localStorage)
- Clave: `profea.aiCredits.confirmBeforeGenerate`

**DB descartada** porque requeriría nueva columna en `user_navigation_preferences` → migración remota → fuera de scope del prompt.

---

## Decisión de implementación: useSyncExternalStore vs useEffect+setState

El lint rule `react-hooks/set-state-in-effect` prohibe `setState` sincrónico dentro de un `useEffect`. El enfoque original (`useEffect` + `setState`) generaba 1 error de lint.

**Solución:** `useSyncExternalStore(subscribe, readStorage, () => true)`
- React docs pattern oficial para stores externos
- Sin setState en efectos
- SSR-safe con server snapshot
- Soporte multi-instancia via módulo-level pub/sub

---

## Comportamiento

| Escenario | Comportamiento |
|-----------|---------------|
| `confirmBeforeGenerate = true` (default) | Modal aparece con estimado + opción "No volver a mostrar" |
| `confirmBeforeGenerate = false` | Generación directa sin modal |
| Modal + checkbox marcado + confirmar | Modal cierra, preferencia guardada como `false`, generación inicia |
| Modal + cancelar | Preferencia sin cambio, sin generación |
| Toggle desactivado desde panel | Generación directa en próximas llamadas |
| Toggle reactivado desde panel | Modal vuelve a aparecer |
| Error en fetch de estimado | Generación directa (fallback, sin modal independiente de preferencia) |
| Credits UI desactivada | Generación directa (sin modal, sin preferencia aplicada) |

---

## Validación

```
npm run lint   → 0 errors, 10 warnings (todos preexistentes)
npx tsc --noEmit → sin salida (0 errores)
npm run build  → ✓ Compiled successfully
```

---

## Restricciones respetadas

- No push
- No producción
- No migraciones remotas
- No secretos impresos
- No cambios en backend/servidor de créditos
- Auth, balance check y RLS intactos
