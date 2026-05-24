# PROMPT 15.4C — Diagnóstico y hardening: error blueprint IA

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit base:** `252dfc7` (post 15.4A) + cambio 15.4B (modelo configurable)  
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` ✅ |
| Working tree antes | Limpio (solo el cambio 15.4B en `test-prep.ts`) ✅ |
| `.env.local` trackeado | ❌ No ✅ |
| Secretos en archivos trackeados | Solo referencias documentales ✅ |

---

## 2. Síntoma reportado

El usuario intentó generar el blueprint en el browser (Preview PROMPT 15.4B) y recibió el mensaje de error:

> **"No pudimos generar una estructura válida."**

Este mensaje corresponde al código `TEST_PREP_BLUEPRINT_SCHEMA_INVALID` o `TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED` en el diccionario `ERROR_MESSAGES`.

---

## 3. Logs de Vercel encontrados

Log relevante en la Preview anterior (`https://profeaplus-catzvgjsc-mavi-innovaitions-projects.vercel.app`):

```
2026-05-24T22:48:58.96Z  error  [test-pre…  (truncado en UI)
```

**Patrón de créditos en ledger STAGING:**
```json
[
  { "type": "refund",  "amount": 60,  "operation_type": "test_prep_suggest_blueprint", "created_at": "2026-05-24 22:49:00.124" },
  { "type": "reserve", "amount": -60, "operation_type": "test_prep_suggest_blueprint", "created_at": "2026-05-24 22:49:00.022" }
]
```

**Interpretación:** `reserve → refund` sin ningún `commit`. Esto confirma que el error ocurrió **dentro de `execute()`**, disparando el refund automático de `runWithAiCredits`. No hubo pérdida de créditos.

---

## 4. Causa probable

La variable de entorno `GEMINI_MODEL_TEST_PREP_BLUEPRINT = gemini-2.5-flash-lite` configurada en Vercel Preview no es un model ID válido en la API de Google GenAI. Gemini 2.5 Flash no tiene variante "lite" con ese nombre.

**Posible código de error de la API:** `404 NOT_FOUND` o similar.

El código anterior no detectaba ni diferenciaba este caso — cualquier error en el Gemini call caía en `TEST_PREP_BLUEPRINT_GENERATION_FAILED`, dando el mensaje genérico al usuario.

**Diagnóstico limitado en logs anteriores:** Sin el `modelFamily` en el log de error, sin `isModelNotFound`, y sin `TEST_PREP_BLUEPRINT_MODEL_SELECTED`, era imposible confirmar la causa desde los logs de Vercel.

---

## 5. Correcciones aplicadas en `src/app/actions/test-prep.ts`

### 5.1 Nuevo error code en `ERROR_MESSAGES`

```typescript
GEMINI_MODEL_NOT_FOUND:
  "El modelo de IA configurado no está disponible. Contacta soporte.",
```

### 5.2 Log `TEST_PREP_BLUEPRINT_MODEL_SELECTED` (antes del prompt)

`blueprintModel` se declara antes de construir el prompt, y se loggea su valor (nombre de familia, no API key ni secreto):

```typescript
console.info("[test-prep] TEST_PREP_BLUEPRINT_MODEL_SELECTED", {
  code: "TEST_PREP_BLUEPRINT_MODEL_SELECTED",
  documentId,
  modelFamily: blueprintModel,
});
```

### 5.3 Detección `isModelNotFound` en GEMINI_CALL_FAILED

```typescript
const isModelNotFound = /404|NOT_FOUND|model.*not.*found|invalid.*model/i.test(errMsg);
// ...
if (isModelNotFound) throw new Error("GEMINI_MODEL_NOT_FOUND");
```

El log `TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED` ahora incluye `modelFamily` e `isModelNotFound`.

### 5.4 Log `TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED`

Nuevo log tras recibir respuesta no vacía de Gemini, con metadatos seguros:

```typescript
console.info("[test-prep] TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED", {
  documentId,
  responseLength: trimmedResponse.length,
  firstChar: trimmedResponse[0],
  lastChar: trimmedResponse[trimmedResponse.length - 1],
  hasJsonFence: trimmedResponse.includes("```"),
  hasOpeningBrace: trimmedResponse.includes("{"),
  hasClosingBrace: trimmedResponse.includes("}"),
});
```

### 5.5 Log `TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED` enriquecido

Mismos metadatos de respuesta en caso de fallo de extracción JSON.

### 5.6 Log `TEST_PREP_BLUEPRINT_SCHEMA_INVALID` enriquecido

```typescript
console.error("[test-prep] TEST_PREP_BLUEPRINT_SCHEMA_INVALID", {
  schemaErrorMessage: schemaErr instanceof Error ? schemaErr.message : "unknown",
  hasVersion: "version" in (raw ?? {}),
  versionValue: (raw ?? {}).version,
  hasMaterialGoal: typeof (raw ?? {}).material_goal === "string",
  sectionsCount: Array.isArray((raw ?? {}).sections) ? ... : -1,
  hasEstimatedTotalQuestions: typeof (raw ?? {}).estimated_total_questions === "number",
});
```

### 5.7 `extractJsonObjectFromAiText` — regex global para fences

Antes: un solo `replace` podía dejar fences residuales si había múltiples.  
Después: dos `replace` con flag `gi` eliminan cualquier variación de ` ```json ` y ` ``` `.

### 5.8 `validateTestPrepBlueprint` — tolerancia

| Campo | Antes | Después |
|---|---|---|
| `version` | Solo acepta `=== 1` (number) | Acepta `1` o `"1"` |
| `estimated_total_questions` | Solo `typeof === "number"` | Acepta string numérico (`parseInt`) |

### 5.9 Prompt reforzado

Instrucción al inicio del prompt (antes de cualquier contexto pedagógico):

```
IMPORTANTE: Tu respuesta debe ser ÚNICAMENTE el objeto JSON, sin ningún texto adicional,
sin explicaciones, sin markdown, sin bloques de código, sin ```json, sin ```.
Solo el JSON puro comenzando con { y terminando con }.
Si agregas cualquier texto fuera del JSON, la respuesta será rechazada.
```

Y al final del prompt:
```
Responde SOLO JSON válido. Sin markdown. Sin bloque ```json. Sin texto antes ni después del JSON.
```

---

## 6. Seguridad

| Check | Resultado |
|---|---|
| `modelFamily` loggeado | ✅ Sí — es nombre de modelo, no secreto |
| API key impresa | ❌ No ✅ |
| Prompt completo loggeado | ❌ No ✅ |
| Respuesta IA completa loggeada | ❌ No ✅ |
| Solo metadatos de respuesta | ✅ (`responseLength`, `firstChar`, `lastChar`, booleans) |
| Producción tocada | ❌ No ✅ |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK |

---

## 8. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-c6begq2be-mavi-innovaitions-projects.vercel.app` |
| Target | `null` ✅ |
| Ready state | `READY` ✅ |
| Producción tocada | ❌ NO ✅ |

---

## 9. Acción requerida para QA real

Para confirmar si la causa raíz es el model ID inválido:

1. Abrir Vercel → Settings → Environment Variables → Preview
2. Cambiar `GEMINI_MODEL_TEST_PREP_BLUEPRINT` de `gemini-2.5-flash-lite` a `gemini-2.0-flash-lite` (válido) — o eliminar la variable para usar el fallback `gemini-2.5-flash`
3. Re-deploy Preview: `npx vercel --yes`
4. Generar blueprint en browser: `https://profeaplus-c6begq2be-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`
5. Revisar logs en Vercel → Functions → `TEST_PREP_BLUEPRINT_MODEL_SELECTED` y resultado

---

## 10. Próximo paso

Una vez que `has_blueprint = true` en STAGING:

**PROMPT 15.5** — Generación completa de preguntas finales con IA:
- Acción `generateTestPrepQuestions`
- Usa `blueprint_json` como base
- Inserta preguntas en `test_prep_questions`
- Actualiza `status` a `generated`
- Operación `test_prep_generate_document` en catálogo de créditos
