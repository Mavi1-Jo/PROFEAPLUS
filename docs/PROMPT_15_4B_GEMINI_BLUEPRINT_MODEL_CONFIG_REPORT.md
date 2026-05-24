# PROMPT 15.4B — Modelo Gemini configurable para blueprint de Preparación de pruebas

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit base:** `252dfc7`  
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Permitir que `suggestTestPrepBlueprint` use un modelo Gemini configurable por variable de entorno, sin afectar producción ni otros módulos.

---

## 2. Cambio implementado

**Archivo:** `src/app/actions/test-prep.ts`

Antes del `runWithAiCredits` call, se añade:

```typescript
const blueprintModel =
  process.env.GEMINI_MODEL_TEST_PREP_BLUEPRINT ||
  process.env.GEMINI_MODEL ||
  "gemini-2.5-flash";
```

El campo `model` en `ai.models.generateContent` pasa de hardcodeado a `blueprintModel`.

---

## 3. Variables de entorno

| Variable | Prioridad | Descripción |
|---|---|---|
| `GEMINI_MODEL_TEST_PREP_BLUEPRINT` | 1° | Específica para blueprint de preparación de pruebas |
| `GEMINI_MODEL` | 2° | Fallback global para módulos que la soporten |
| `"gemini-2.5-flash"` | 3° | Fallback hardcodeado — mismo modelo que antes |

**Para Preview:** agregar en Vercel → Settings → Environment Variables:
```
GEMINI_MODEL_TEST_PREP_BLUEPRINT = gemini-2.5-flash-lite
```

**Producción:** no tiene esta variable → usa `"gemini-2.5-flash"` (sin cambio).

---

## 4. Alcance del cambio

- Solo afecta `suggestTestPrepBlueprint` en `src/app/actions/test-prep.ts`.
- Ningún otro módulo (monthly-planning, resources, reinforcement, etc.) fue modificado.
- El modelo no se loggea — los logs solo incluyen `documentId, sourceType, creditMode, hasMonthlyPlan`.
- No se tocan créditos, wallet, ledger ni lógica de facturación.

---

## 5. Seguridad

| Check | Resultado |
|---|---|
| `blueprintModel` loggeado | ❌ No |
| API key impresa | ❌ No |
| Prompt completo loggeado | ❌ No |
| Respuesta IA loggeada | ❌ No |
| Producción tocada | ❌ No |
| Push | ❌ No |

---

## 6. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK |
