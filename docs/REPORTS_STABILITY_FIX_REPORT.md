# PROFEA — Reporte de estabilización: Módulo de informes / DATABASE_URL / LangGraph

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Tipo:** Corrección de estabilidad y resiliencia  
**Commit:** `fix: stabilize report generation storage fallback`

---

## Errores originales

| Error | Síntoma |
|---|---|
| `getaddrinfo ENOTFOUND base` | DATABASE_URL apuntaba a un host inválido o era un placeholder |
| `password authentication failed for user "postgres"` | DATABASE_URL usa conexión directa (puerto 5432, usuario `postgres`) en vez de Transaction Pooler |
| Error genérico expuesto al usuario | El catch en `report.ts` propagaba el mensaje técnico directamente |

---

## Causa técnica

### Problema 1 — DATABASE_URL apunta a conexión directa

El archivo `.env.local` (y posiblemente Vercel) tenía configurado:

```
DATABASE_URL = postgresql://postgres:<password>@db.<project>.supabase.co:5432/postgres
```

Esto es la **URL de conexión directa** a Supabase, que:
- Requiere usuario `postgres` (sin project ref)
- Usa puerto `5432`
- No es apta para entornos serverless (conexiones persistentes)
- Puede fallar por autenticación si el password no coincide con el de la conexión directa

Para LangGraph en Vercel se necesita el **Transaction Pooler**:

```
DATABASE_URL = postgresql://postgres.<PROJECT_REF>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

Se obtiene en: **Supabase → Project Settings → Database → Connection pooling → Transaction → URI**

### Problema 2 — `checkpointer.ts` no validaba la URL antes de usarla

El módulo anterior creaba el `pg.Pool` con cualquier valor de `DATABASE_URL`, incluso si era inválido, placeholder (`base`), o ausente. El error aparecía solo al llamar `ensureSetup()` → `checkpointer.setup()`, ya dentro de la ejecución del grafo, con un error técnico sin contexto.

### Problema 3 — `report.ts` exponía errores técnicos al usuario

El bloque `catch` anterior hacía:
```typescript
yield { error: msg }; // ← msg podía ser "password authentication failed for user postgres"
```

---

## Archivos auditados y modificados

| Archivo | Modificado | Cambio |
|---|---|---|
| `src/lib/ai/graph/checkpointer.ts` | ✅ Sí | Validación de URL, fallback a MemorySaver, errores mapeados |
| `src/app/actions/report.ts` | ✅ Sí | `recordUsageEvent`, catch con mapeo completo de errores |
| `src/lib/ai/graph/report/workflow.ts` | No | Sin cambios — ya importa `checkpointer` correctamente |
| `src/lib/ai/graph/report/nodes.ts` | No | Sin cambios — modelo `gemini-1.5-flash` correcto |
| `src/lib/ai/graph/report/state.ts` | No | Sin cambios |

---

## Cambios realizados

### `src/lib/ai/graph/checkpointer.ts` — Reescritura completa

**Nueva arquitectura:**

```
DATABASE_URL presente y válida?
  ├── SÍ (host válido, password presente) → PostgresSaver (persistencia real)
  └── NO (ausente, inválida, host=base/localhost) → MemorySaver (fallback sin persistencia)

ensureSetup() llama a PostgresSaver.setup()
  ├── OK → setupDone = true
  └── ERROR (ENOTFOUND, password failed, timeout) → error con mensaje accionable (no técnico)
```

**Validaciones de la URL:**
- No vacía / no `undefined`
- Parseable como URL
- Hostname no es `""`, `"base"` ni `"localhost"`
- Contiene contraseña

**Exports:** `checkpointer`, `isUsingPostgresCheckpointer`, `ensureSetup`

### `src/app/actions/report.ts` — Mejoras

1. Importa `recordUsageEvent` de `@/lib/usage` (reemplaza insert inline)
2. Bloque `catch` mapea errores a mensajes claros:

| Error técnico | Mensaje al usuario |
|---|---|
| `ENOTFOUND`, `ECONNREFUSED`, `password authentication failed`, `connection`, `timeout` | Mensaje de configuración de DATABASE_URL/Pooler |
| `GEMINI_API_KEY`, `API key`, `apiKey` | Mensaje de configuración de GEMINI |
| mensajes de `límite` / `plan` | Se pasan tal cual (ya son amigables) |
| Cualquier otro | Mensaje genérico no técnico |

---

## Estrategia de fallback

| Escenario | Comportamiento |
|---|---|
| DATABASE_URL válida con Transaction Pooler | PostgresSaver — persistencia real, human-in-the-loop funciona entre requests |
| DATABASE_URL ausente | MemorySaver — informes funcionan, HITL funciona solo dentro de la misma invocación serverless |
| DATABASE_URL con host inválido (`base`, vacío) | MemorySaver — igual que ausente, warning en logs |
| DATABASE_URL con conexión directa (port 5432) | PostgresSaver intentado; si falla `setup()`, error claro al usuario indicando cómo configurar |
| Error de conexión en `ensureSetup()` | Error amigable, no stack técnico. Log seguro en servidor |
| Error de Gemini API | Mensaje amigable, no técnico |

**Nota sobre MemorySaver en serverless:** El estado LangGraph se mantiene en memoria RAM del proceso. En Vercel, si la misma instancia "cálida" atiende ambas requests (inicial y feedback), el HITL funciona. Si Vercel usa una instancia distinta, el estado se pierde. Para HITL confiable en producción se requiere DATABASE_URL correcta con Transaction Pooler.

---

## Cómo configurar DATABASE_URL en Vercel (instrucciones)

1. Ir a [Supabase Dashboard](https://supabase.com) → tu proyecto → **Settings → Database**
2. Sección **Connection pooling** → modo **Transaction**
3. Copiar la **Connection string (URI)**:
   ```
   postgresql://postgres.[PROJECT_REF]:[DB_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
   ```
4. Ir a **Vercel Dashboard** → tu proyecto → **Settings → Environment Variables**
5. Crear o editar `DATABASE_URL` con esa URI
6. Aplicar a **Production** (y Preview si se desea)
7. Hacer **Redeploy** desde Vercel para que tome efecto

---

## Modelos Gemini verificados

| Módulo | Paquete | Modelo | Consistente |
|---|---|---|---|
| Report nodes | `@langchain/google-genai` | `gemini-1.5-flash` | ✅ |
| Grading nodes | `@langchain/google-genai` | `gemini-1.5-flash` | ✅ |
| Otras acciones IA | `@google/genai` | `gemini-2.5-flash` | ✅ (diferente paquete, OK) |

Los dos grafos LangGraph usan `@langchain/google-genai` con `gemini-1.5-flash`. Las acciones directas de IA usan `@google/genai` con `gemini-2.5-flash`. Esta convivencia es correcta — son rutas distintas, sin conflicto.

---

## Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npm run build` | ✅ Sin errores — `/app/informes` compiló como `ƒ Dynamic` |
| `npm test` (tsc --noEmit) | ✅ Sin errores de tipos |

---

## Riesgos pendientes

1. **DATABASE_URL en Vercel Production:** Debe actualizarse manualmente para apuntar al Transaction Pooler. Hasta que se corrija, se usará MemorySaver en producción (informes funcionan, HITL puede fallar entre requests de distintas instancias).

2. **`setupDone` global en serverless:** En Vercel, la variable `setupDone` es por instancia. Si la instancia es nueva, `ensureSetup()` se llama de nuevo. Esto es correcto y esperado.

3. **Primera conexión lenta:** La primera vez que se usa PostgresSaver en una instancia fría, `setup()` puede tardar ~1-2s. Esto es normal.

4. **Sin `pgbouncer=true` en la URL:** Para Transaction Pooler de Supabase se recomienda agregar `?pgbouncer=true` al final de la URI. Esto mejora la compatibilidad con PgBouncer. El código actual funcionará sin él, pero puede haber warnings.
