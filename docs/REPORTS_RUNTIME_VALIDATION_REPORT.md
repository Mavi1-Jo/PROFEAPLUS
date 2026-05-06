# PROFEA — Validación Runtime: Informes y Evaluaciones con LangGraph Fallback

**Fecha:** 2026-05-06  
**Commit validado:** `07a7f10` — `fix: fallback to MemorySaver when PostgresSaver.setup() fails at runtime`  
**Rama:** `main`  
**Validador:** Claude Code (QA Lead automático) + validación manual usuario

---

## 1. Preflight Git y seguridad

| Ítem | Estado |
|------|--------|
| Rama | `main` |
| Commit de partida | `07a7f10` — working tree limpio |
| `.env.local` trackeado | No |
| `supabase/.temp/` trackeado | No |
| Archivos sensibles trackeados | Ninguno |

---

## 2. Auditoría estática del fix LangGraph

### `src/lib/ai/graph/checkpointer.ts`

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| `getActiveCheckpointer()` exportada | ✅ | Línea 61 |
| `ensureSetup()` exportada | ✅ | Línea 69 |
| `activeInstance` mutable (`let`) | ✅ | Línea 40 |
| Fallback real a `new MemorySaver()` en `catch` de `setup()` | ✅ | Líneas 85-86 |
| `setupDone = true` tras fallback | ✅ | Línea 87 |
| No relanza error tras fallback | ✅ | Comentario explícito línea 88 |
| Validación de URL antes de crear pool | ✅ | `validateDatabaseUrl()` líneas 7-32 |

### `src/lib/ai/graph/report/workflow.ts`

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| `getReportGraph()` exportada (async) | ✅ | Línea 47 |
| Compilación lazy (`_reportGraph` singleton) | ✅ | Líneas 45-56 |
| `await ensureSetup()` antes de `compile()` | ✅ | Línea 50 |
| `checkpointer: getActiveCheckpointer()` | ✅ | Línea 52 |
| No exporta `reportGraph` compilado a nivel módulo | ✅ | Solo `getReportGraph()` |

### `src/lib/ai/graph/grading/workflow.ts`

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| `getGradingGraph()` exportada (async) | ✅ | Línea 48 |
| Compilación lazy (`_gradingGraph` singleton) | ✅ | Líneas 46-57 |
| `await ensureSetup()` antes de `compile()` | ✅ | Línea 51 |
| `checkpointer: getActiveCheckpointer()` | ✅ | Línea 52 |
| No exporta `gradingGraph` compilado a nivel módulo | ✅ | Solo `getGradingGraph()` |

### `src/app/actions/report.ts`

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| Importa `getReportGraph` | ✅ | Línea 3 |
| Usa `const graph = await getReportGraph()` | ✅ | Línea 39 |
| `graph.getState(config)` | ✅ | Líneas 41, 160 |
| `graph.stream(...)` | ✅ | Línea 117 |
| `graph.updateState(...)` | ✅ | Línea 104 |
| Sin referencia directa a `reportGraph` | ✅ | Ausente en todo el archivo |
| Sin llamada directa a `ensureSetup()` | ✅ | Eliminada |

### `src/app/actions/grading.ts`

| Criterio | Estado | Evidencia |
|----------|--------|-----------|
| Importa `getGradingGraph` | ✅ | Línea 3 |
| Usa `const graph = await getGradingGraph()` | ✅ | Línea 42 |
| `graph.getState(config)` | ✅ | Líneas 44, 117 |
| `graph.stream(...)` | ✅ | Línea 74 |
| `graph.updateState(...)` | ✅ | Línea 61 |
| Sin referencia directa a `gradingGraph` | ✅ | Ausente en todo el archivo |
| Sin llamada directa a `ensureSetup()` | ✅ | Eliminada |

**Resultado auditoría: ✅ TODOS LOS CRITERIOS CUMPLIDOS**

---

## 3. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores (salida vacía = OK) |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ Compilación exitosa — 33 rutas generadas |
| `/app/informes` en build | ✅ Aparece como ruta dinámica `ƒ` |
| `/app/evaluar` en build | ✅ Aparece como ruta dinámica `ƒ` |

---

## 4. Rutas locales (servidor `npm run dev`)

| Ruta | HTTP | Logs |
|------|------|------|
| `/app` | 200 ✅ | Sin errores |
| `/app/informes` | 200 ✅ | Sin errores |
| `/app/evaluar` | 200 ✅ | Sin errores |
| `/app/cursos` | 200 ✅ | Sin errores |

Logs de startup: sin menciones de `AI_CHECKPOINTER`, `PostgresSaver`, `MemorySaver`, `ENOTFOUND`, ni `DATABASE_URL`. Esto es correcto: el checkpointer se inicializa de forma lazy, solo al ejecutar la primera generación.

---

## 5. Estado de DATABASE_URL

| Ítem | Valor |
|------|-------|
| `.env.local` contiene `DATABASE_URL` | Sí |
| Tipo de conexión | Conexión directa (`db.*.supabase.co`) |
| Resultado esperado en producción (Vercel serverless) | `PostgresSaver.setup()` puede fallar → fallback a `MemorySaver` |
| Resultado esperado en local dev | `PostgresSaver` puede funcionar (no hay restricción serverless) |

**Recomendación para Vercel Production:** cambiar `DATABASE_URL` al Transaction Pooler:
- Host: `aws-0-us-east-1.pooler.supabase.com` (o la región de tu proyecto)
- Puerto: `6543`
- Usuario: `postgres.PROJECT_REF`
- Contraseña: la misma de la conexión directa

Esto activará `PostgresSaver` con persistencia real para la funcionalidad Human-in-the-Loop (HITL). Sin el pooler, el grafo usa `MemorySaver` y **la aprobación docente (pausa entre nodos) no persiste entre invocaciones serverless**.

---

## 6. Runtime IA — Prueba manual

| Prueba | Estado |
|--------|--------|
| Generación de informe (`/app/informes`) | Pendiente validación manual del usuario |
| Evaluación asistida (`/app/evaluar`) | Pendiente validación manual del usuario |

**Instrucciones para el usuario:**

1. Abrir http://localhost:3000/app/informes
2. Iniciar sesión si corresponde
3. Seleccionar curso y alumno real o de prueba
4. Hacer clic en "Generar informe con IA"
5. Confirmar que:
   - El informe se genera sin error `ENOTFOUND base`
   - No aparece `password authentication failed`
   - No aparece error de `PostgresSaver.setup()`
   - Si aparece en consola `[AI_CHECKPOINTER_FALLBACK]`, es un warning aceptable (el informe igual se genera)
6. Registrar resultado: `INFORME_RUNTIME_LOCAL: ✅ OK / ⚠️ WARNING / ❌ ERROR`

---

## 7. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` trackeado en git | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| `postgresql://` o `postgres://` hardcodeado en `src/` | No ✅ |
| Claves `sk-` hardcodeadas | No ✅ |
| Claves `AIza` hardcodeadas | No ✅ |
| `DATABASE_URL=` valor hardcodeado en `src/` | No ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` valor hardcodeado | No — solo `process.env` en server-side ✅ |
| `GEMINI_API_KEY` valor hardcodeado | No — solo `process.env` en server actions ✅ |

---

## 8. Commit de documentación

| Ítem | Valor |
|------|-------|
| Archivo creado | `docs/REPORTS_RUNTIME_VALIDATION_REPORT.md` |
| Push realizado | No |

---

## 9. Veredicto técnico (validaciones estáticas + rutas)

> **Informes estabilizados con warning MemorySaver posible en producción.**
>
> El fix es correcto y completo a nivel de código. El sistema ya no crashea por `PostgresSaver.setup()`. Con la conexión directa actual (`DATABASE_URL` no-pooler), en Vercel el checkpointer degradará silenciosamente a `MemorySaver`, permitiendo la generación de informes sin interrupción visible para el usuario. La única limitación es que la pausa HITL (aprobación docente) no persiste entre invocaciones serverless.
>
> **Para activar persistencia HITL completa en producción:** configurar `DATABASE_URL` con el Transaction Pooler de Supabase (puerto 6543).
>
> **Para completar esta validación:** ejecutar la prueba manual de generación real de informe y registrar el resultado `INFORME_RUNTIME_LOCAL`.
