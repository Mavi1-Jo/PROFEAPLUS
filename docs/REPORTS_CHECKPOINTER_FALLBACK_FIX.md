# PROFEA — Fix: Overlay crítico por AI Checkpointer Fallback

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit del fix:** ver sección 6  

---

## 1. Causa del issue

Al generar informes en `/app/informes`, la consola mostraba:

```
[AI_CHECKPOINTER_ERROR] PostgresSaver.setup() falló: getaddrinfo ENOTFOUND db.*.supabase.co
```

Este `console.error` activaba el **overlay rojo de Next.js** en modo desarrollo, dando la impresión de un error fatal. Sin embargo, el sistema ya tenía fallback a `MemorySaver` y la generación de informes continuaba sin interrupción.

---

## 2. Por qué era un fallback controlado

`DATABASE_URL` en el entorno local apunta a la **conexión directa** de Supabase (`db.*.supabase.co`), no al Transaction Pooler. En entornos serverless (Vercel), esta conexión puede fallar con `ENOTFOUND` porque:

- El host directo no es resoluble desde funciones edge/serverless.
- La conexión directa requiere soporte de conexiones persistentes que los serverless no proveen.

El código ya degradaba a `MemorySaver` en el `catch`, pero usaba `console.error` para registrarlo, lo que Next.js interpreta como un error bloqueante y muestra en el overlay del navegador.

---

## 3. Qué se cambió

### Archivo: `src/lib/ai/graph/checkpointer.ts`

| Cambio | Detalle |
|--------|---------|
| `console.error("[AI_CHECKPOINTER_ERROR]"...)` eliminado | Era la causa del overlay. No corresponde a un error fatal si hay fallback. |
| Reemplazado por `console.warn("[AI_CHECKPOINTER_FALLBACK]"...)` | Warning controlado, no activa overlay de Next.js. |
| Helper `getSafeDatabaseUrl()` | Reemplaza `validateDatabaseUrl()`. Valida protocolo Postgres, hostname y formato. Devuelve `null` si la URL no es utilizable, sin imprimir credenciales. |
| Validación de protocolo explícita | Acepta solo `postgresql:` o `postgres:`. Descarta URLs de otro protocolo silenciosamente. |
| No imprime DATABASE_URL en ningún caso | El helper solo registra el tipo de problema, nunca la URL ni la contraseña. |

---

## 4. Qué significa MemorySaver

Con `MemorySaver` como checkpointer:

- **Los informes se generan correctamente** — el grafo LangGraph funciona igual.
- **La pausa HITL persiste dentro de la misma invocación** — el profesor puede aprobar o corregir el borrador en el mismo request.
- **La pausa HITL NO persiste entre reinicios del servidor** — en Vercel serverless, si la función se recicla entre la pausa y la respuesta del profesor, el thread_id se pierde.
- **No hay pérdida de datos del alumno** — Supabase guarda todo; solo se pierde el estado interno del grafo.

---

## 5. Qué queda pendiente para persistencia completa

Para activar `PostgresSaver` con persistencia real entre invocaciones serverless, configurar en **Vercel Production**:

```
DATABASE_URL=postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres
```

Parámetros clave:
- **Host:** `*.pooler.supabase.com` (Transaction Pooler, no conexión directa)
- **Puerto:** `6543`
- **Usuario:** `postgres.PROJECT_REF`
- **Contraseña:** la misma del panel de Supabase

Con esta configuración, `getSafeDatabaseUrl()` pasará la validación, `PostgresSaver.setup()` tendrá éxito y el HITL completo funcionará en producción.

---

## 6. Validaciones

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas — `/app/informes` y `/app/evaluar` presentes |
| `/app/informes` HTTP | ✅ 200 |
| `/app/evaluar` HTTP | ✅ 200 |
| Overlay rojo por checkpointer | ✅ Eliminado — ahora es `console.warn` |
