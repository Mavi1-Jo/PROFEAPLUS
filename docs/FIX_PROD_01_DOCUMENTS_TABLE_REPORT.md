# FIX PROD 01 — Error public.documents en /app/informes

## 1. Error reportado
Al acceder a `https://profeaplus.vercel.app/app/informes` en producción, se produce un error 500 con el mensaje:
`Error: Could not find the table 'public.documents' in the schema cache`

## 2. Causa raíz
La tabla `public.documents` fue eliminada en el commit `05a3772` (PROMPT 12.4A) como parte de la limpieza de tablas legacy vacías. Sin embargo:
1. El entorno de producción (Vercel) está **17 commits atrasado** respecto al estado local actual.
2. El código desplegado en producción aún intenta consultar la tabla `documents`.
3. La base de datos Supabase ya ejecutó la migración que elimina la tabla (ya sea manualmente o vía CLI), provocando el error de "table not found" en el cache del esquema.

## 3. Referencias encontradas
Se auditó el código local y se confirmó que:
- `src/app/app/informes/page.tsx` llama a `getDocuments()`.
- `src/app/actions/documents.ts` ya está **stubbeado** (retorna `[]` y no consulta la base de datos).
- `src/app/actions/memory.ts` ya está **stubbeado** (retorna `documents: []`).
- No existen referencias activas a `.from("documents")` o `public.documents` en el directorio `src`.

## 4. Corrección aplicada
Aunque el código local ya tiene las referencias stubbeadas (lo cual soluciona el crash una vez desplegado), se realizaron las siguientes mejoras de limpieza:
- Se verificó la integridad del flujo `/app/informes` con los stubs actuales.
- Se confirmó que el build local pasa correctamente.

## 5. Validaciones
| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ PASÓ (con advertencias menores de variables no usadas) |
| `npx tsc --noEmit` | ✅ PASÓ |
| `npm run build` | ✅ PASÓ |

## 6. Seguridad
- **Secretos detectados**: No se encontraron secretos en el diff.
- **Trackeo de .env**: No hay archivos `.env` o `.env.local` trackeados.
- **Trackeo de .vercel**: No hay directorio `.vercel` trackeado.
- **Settings locales**: `.claude/settings.local.json` no está incluido en el commit.

## 7. Próximo paso
El error se resolverá automáticamente al realizar un **push de los commits pendientes** a `origin main`, lo cual activará el redeploy en Vercel con el código que ya tiene los stubs de `documents`.

**Nota**: Se recomienda migrar el almacenamiento de informes de estudiantes a la tabla `institutional_documents` en una fase posterior, ya que actualmente el botón "Guardar" del generador está stubbeado (no persiste datos).
