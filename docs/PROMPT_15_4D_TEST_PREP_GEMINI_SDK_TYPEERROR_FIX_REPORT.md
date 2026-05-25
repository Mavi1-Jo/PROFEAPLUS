# PROMPT 15.4D — Fix TypeError SDK Gemini en blueprint Test Prep

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit base:** `557f576` (fix: harden test prep blueprint JSON diagnostics)  
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` ✅ |
| Commit base | `557f576` ✅ |
| Working tree | Limpio ✅ |
| Secretos trackeados | ❌ No ✅ |

---

## 2. Logs que activaron este prompt

```text
TEST_PREP_BLUEPRINT_START
TEST_PREP_BLUEPRINT_MODEL_SELECTED modelFamily: gemini-2.0-flash-lite
TEST_PREP_BLUEPRINT_CONTEXT_READY
TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED
  errorName: TypeError
  errorStatus: undefined
  isQuotaError: false
  isUnavailable: false
  isModelNotFound: false
```

---

## 3. Auditoría — diferencia con acciones que funcionan

Todas las acciones que usan Gemini exitosamente (`question-bank`, `resources`, `monthly-planning`, etc.) pasan:

```typescript
config: {
  responseMimeType: "application/json",
  responseSchema: { ... },
}
```

El blueprint de test-prep NO pasaba `config`. Esta es la diferencia estructural más relevante encontrada.

El `TypeError` con `errorStatus: undefined` ocurría dentro del try/catch del call Gemini — antes de recibir respuesta exitosa (`TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED` nunca apareció en logs). El stack era inaccesible con el logging anterior.

---

## 4. Causa identificada (hipótesis confirmable por logs nuevos)

El SDK `@google/genai` v1.46.0 puede lanzar un `TypeError` interno durante la transformación de parámetros o procesamiento de respuesta cuando se llama sin `config.responseMimeType`. El nuevo logging agrega `errorMessage` y `stackTop` para confirmar el stack exacto en el próximo intento.

---

## 5. Fix aplicado en `src/app/actions/test-prep.ts`

### 5.1 Nuevo error code `GEMINI_QUOTA_OR_RATE_LIMIT`

```typescript
GEMINI_QUOTA_OR_RATE_LIMIT:
  "Gemini alcanzó un límite temporal de uso. Intenta nuevamente más tarde.",
```

### 5.2 Helper `generateGeminiTextForTestPrepBlueprint`

Nuevo helper privado que encapsula toda la lógica de llamada Gemini con dos capas de resiliencia:

**Capa 1 — SDK con string simple:**
```typescript
const aiResult = await ai.models.generateContent({
  model: args.model,
  contents: args.prompt,  // string directo, evita transformación Content array
});
```

**Capa 2 — REST fallback (solo si SDK lanza TypeError):**
```typescript
const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.model)}:generateContent?key=...`,
  {
    method: "POST",
    body: JSON.stringify({
      contents: [{ parts: [{ text: args.prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  }
);
```

### 5.3 Logging enriquecido en `GEMINI_CALL_FAILED`

Nuevo logging con `errorMessage` (truncado a 240 chars) y `stackTop` (primeras 2 líneas), para diagnosticar el stack exacto del TypeError:

```typescript
console.error("[test-prep] TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED", {
  errorMessage: safeErrorMessage,
  stackTop: safeStackTop,
  isTypeError,
  ...
});
```

### 5.4 Log `TEST_PREP_BLUEPRINT_SDK_TYPEERROR_FALLBACK`

Nuevo log que indica cuándo se activa el fallback REST por TypeError del SDK.

### 5.5 `execute()` simplificado

El bloque try/catch de 20 líneas fue reemplazado por:
```typescript
const aiText = await generateGeminiTextForTestPrepBlueprint({
  model: blueprintModel,
  prompt,
  documentId,
  creditMode,
});
```

---

## 6. Seguridad

| Check | Resultado |
|---|---|
| `GEMINI_API_KEY` impresa | ❌ No ✅ |
| URL con API key loggeada | ❌ No ✅ |
| Prompt completo loggeado | ❌ No ✅ |
| Respuesta IA completa loggeada | ❌ No ✅ |
| `errorMessage` truncado a 240 chars | ✅ |
| `stackTop` truncado a 300 chars | ✅ |
| `safeBody` REST: solo code/status/message[:180] | ✅ |
| Producción tocada | ❌ No ✅ |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 50 páginas compiladas |

---

## 8. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-ftpiioclm-mavi-innovaitions-projects.vercel.app` |
| Deployment ID | `dpl_AAj8x7cgqLdeEPTynTg2crXqN2fu` |
| Target | `null` ✅ |
| Ready state | `READY` ✅ |
| Producción tocada | ❌ NO ✅ |

---

## 9. QA real — pendiente verificación manual

URL de prueba:
`https://profeaplus-ftpiioclm-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

### Escenarios esperados

**Si SDK funciona con `contents: string`:**
- Log: `TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED` con `responseLength > 0`
- Resultado: blueprint guardado, `status = blueprint_ready`

**Si SDK lanza TypeError + REST funciona:**
- Logs: `TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED` (isTypeError: true) + `TEST_PREP_BLUEPRINT_SDK_TYPEERROR_FALLBACK` + `TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED`
- Resultado: blueprint guardado, `status = blueprint_ready`

**Si ambos fallan:**
- Logs: ambos FAILED — revisar `errorMessage` y `safeBody` para siguiente diagnóstico

### SQL de verificación post-QA

```sql
select id, title, status,
       blueprint_json is not null as has_blueprint,
       jsonb_array_length(coalesce(blueprint_json->'sections','[]'::jsonb)) as sections_count
from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da';
```

---

## 10. Próximo paso

Una vez confirmado `has_blueprint = true` en STAGING:

**PROMPT 15.5** — Generación completa de preguntas finales con IA.
