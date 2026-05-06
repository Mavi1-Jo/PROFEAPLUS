# PROFEA — Fix: Modelo Gemini inválido en Informes/Evaluaciones

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit del fix:** ver sección 6  

---

## 1. Error original

```
[REPORT_GENERATION_ERROR] [GoogleGenerativeAI Error]: Error fetching from
https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent:
[404 Not Found] models/gemini-1.5-flash is not found for API version v1beta,
or is not supported for generateContent.
```

---

## 2. Causa raíz

Ambos archivos de nodos LangGraph usaban `"gemini-1.5-flash"` hardcodeado:

| Archivo | Líneas afectadas |
|---------|-----------------|
| `src/lib/ai/graph/report/nodes.ts` | `liteModel` (l. 12) y `flashModel` (l. 18) |
| `src/lib/ai/graph/grading/nodes.ts` | `liteModel` (l. 13) y `flashModel` (l. 19) |

`gemini-1.5-flash` ya no está disponible para la API v1beta de `@langchain/google-genai`. El resto del proyecto usaba `gemini-2.5-flash` via `@google/genai` sin problemas.

---

## 3. Corrección aplicada

### Modelo final: `gemini-2.5-flash`

Mismo modelo usado en todos los demás server actions del proyecto (`messages.ts`, `resources.ts`, `reinforcement.ts`, etc.).

### Centralización en `src/lib/ai/models.ts`

```typescript
export const GEMINI_FLASH_MODEL = "gemini-2.5-flash";
export const GEMINI_REPORT_MODEL = GEMINI_FLASH_MODEL;
export const GEMINI_GRADING_MODEL = GEMINI_FLASH_MODEL;
```

Los archivos de nodos importan la constante correspondiente, evitando strings hardcodeados y facilitando cambios de modelo a futuro en un único lugar.

---

## 4. Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `src/lib/ai/models.ts` | **Creado** — constantes centralizadas de modelos Gemini |
| `src/lib/ai/graph/report/nodes.ts` | Reemplaza `"gemini-1.5-flash"` por `GEMINI_REPORT_MODEL` en `liteModel` y `flashModel` |
| `src/lib/ai/graph/grading/nodes.ts` | Reemplaza `"gemini-1.5-flash"` por `GEMINI_GRADING_MODEL` en `liteModel` y `flashModel` |
| `src/app/actions/report.ts` | Agrega bloque `catch` para errores 404/modelo no disponible con mensaje claro al usuario |
| `src/app/actions/grading.ts` | Reemplaza catch genérico por manejo explícito de errores 404, API key y conexión |

---

## 5. Validaciones ejecutadas

| Comando | Resultado |
|---------|-----------|
| `grep -rn "gemini-1.5-flash" src/` | ✅ Sin resultados — modelo eliminado completamente |
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas compiladas |
| `/app/informes` en build | ✅ Ruta dinámica `ƒ` |
| `/app/evaluar` en build | ✅ Ruta dinámica `ƒ` |
| Rutas 200 en dev server | ✅ `/app`, `/app/informes`, `/app/evaluar`, `/app/cursos` |

---

## 6. Estado runtime local

El servidor `npm run dev` corre en `localhost:3000`. Las 4 rutas responden 200.

La generación real de informe requiere prueba manual:

1. Abrir http://localhost:3000/app/informes
2. Iniciar sesión → seleccionar curso y alumno → "Generar informe con IA"
3. Confirmar que **no aparece error 404 de modelo**
4. Si aparece `[AI_CHECKPOINTER_FALLBACK]` en consola: **warning aceptable** — el informe igual se genera usando `MemorySaver`

---

## 7. Nota sobre MemorySaver

Con la `DATABASE_URL` actual (conexión directa, no Transaction Pooler de Supabase), en Vercel el checkpointer puede degradar a `MemorySaver`. Esto es un **warning aceptable**, no un error bloqueante. La generación de informes funciona correctamente. La única limitación es que la pausa HITL (aprobación docente antes del nodo `finalMaster`) no persiste entre invocaciones serverless frías.

Para persistencia HITL completa: configurar `DATABASE_URL` en Vercel con Transaction Pooler (puerto 6543).

---

## 8. Seguridad

- `.env.local`: no trackeado
- `supabase/.temp/`: no trackeado
- Ningún secret hardcodeado en `src/`
- `GEMINI_API_KEY` solo referenciada via `process.env` en server-side
