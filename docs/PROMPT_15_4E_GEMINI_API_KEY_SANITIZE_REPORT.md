# PROMPT 15.4E — Sanitización GEMINI_API_KEY para blueprint Test Prep

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit base:** `fd446f9` (fix: add resilient Gemini call for test prep blueprint)  
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` ✅ |
| Commit base | `fd446f9` ✅ |
| Working tree | Limpio ✅ |
| Secretos trackeados | ❌ No ✅ |

---

## 2. Causa confirmada

Los logs del PROMPT 15.4D revelaron la causa exacta del TypeError y del fallo REST:

**SDK TypeError:**
```text
errorName: TypeError
errorMessage: Cannot convert argument to a ByteString because the character at index 0
              has a value of 65279 which is greater than 255.
```

`65279` = `0xFEFF` = **BOM (Byte Order Mark)** U+FEFF. El SDK `@google/genai` intenta convertir la API key a `ByteString` (HTTP header `x-goog-api-key`) y falla porque el BOM no es ASCII (> 255).

**REST fallback 400:**
```text
status: 400 INVALID_ARGUMENT
"API key not valid. Please pass a valid API key."
```

La API de Gemini rechazó la key porque incluía el BOM al inicio.

**Origen probable:** La `GEMINI_API_KEY` fue copiada desde un archivo guardado con codificación UTF-8 with BOM (por ejemplo, Notepad en Windows), o desde un campo de texto que incluía el carácter invisible `﻿` al inicio.

---

## 3. Fix aplicado en `src/app/actions/test-prep.ts`

### 3.1 Helper `getCleanGeminiApiKey()`

```typescript
function getCleanGeminiApiKey(): string | undefined {
  const raw = process.env.GEMINI_API_KEY;
  if (!raw) return undefined;
  return raw.replace(/^﻿/, "").replace(/﻿/g, "").trim();
}
```

Elimina:
- BOM al inicio (`^﻿`)
- Cualquier BOM embebido (`﻿` global)
- Espacios y saltos de línea (`trim()`)

### 3.2 Inicialización del SDK

```typescript
// Antes:
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Después:
const ai = new GoogleGenAI({ apiKey: getCleanGeminiApiKey() });
```

### 3.3 Fallback REST

```typescript
// Antes:
const apiKey = process.env.GEMINI_API_KEY;

// Después:
const apiKey = getCleanGeminiApiKey();
```

### 3.4 Log seguro de diagnóstico

```typescript
console.info("[test-prep] TEST_PREP_GEMINI_KEY_SANITIZED", {
  code: "TEST_PREP_GEMINI_KEY_SANITIZED",
  hasKey: Boolean(apiKey),
  removedBomOrWhitespace: Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== apiKey,
  ),
});
```

No imprime el valor de la key — solo si existe y si fue necesario sanitizarla.

---

## 4. Seguridad

| Check | Resultado |
|---|---|
| Valor de `apiKey` loggeado | ❌ No ✅ |
| Valor de `GEMINI_API_KEY` raw loggeado | ❌ No ✅ |
| `removedBomOrWhitespace` indica solo booleano | ✅ |
| Prompt completo loggeado | ❌ No ✅ |
| Respuesta IA completa loggeada | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 5. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 50 páginas compiladas |

---

## 6. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-62n0emu8j-mavi-innovaitions-projects.vercel.app` |
| Target | `null` ✅ |
| Ready state | `READY` ✅ |
| Producción tocada | ❌ NO ✅ |

---

## 7. QA real — pendiente verificación manual

URL de prueba:
`https://profeaplus-62n0emu8j-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

### Logs esperados (éxito)

```text
TEST_PREP_BLUEPRINT_START
TEST_PREP_BLUEPRINT_MODEL_SELECTED       modelFamily: gemini-2.0-flash-lite
TEST_PREP_BLUEPRINT_CONTEXT_READY
TEST_PREP_GEMINI_KEY_SANITIZED           hasKey: true, removedBomOrWhitespace: true
TEST_PREP_BLUEPRINT_SDK_TYPEERROR_FALLBACK  (si SDK aún falla)
TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED  responseLength > 0
TEST_PREP_BLUEPRINT_SUCCESS              sectionsCount > 0
```

### SQL de verificación

```sql
select id, title, status,
       blueprint_json is not null as has_blueprint,
       jsonb_array_length(coalesce(blueprint_json->'sections','[]'::jsonb)) as sections_count
from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da';
```

Esperado: `status = blueprint_ready`, `has_blueprint = true`, `sections_count > 0`.

---

## 8. Acción recomendada en Vercel para producción

La `GEMINI_API_KEY` en Vercel Preview y Production debería ser re-ingresada desde cero (copiando directamente desde Google AI Studio sin abrir en Notepad) para evitar el BOM. La sanitización en código es un safety net, pero la solución definitiva es una key limpia.

---

## 9. Próximo paso

Una vez `has_blueprint = true` en STAGING:

**PROMPT 15.5** — Generación de preguntas finales con IA.
