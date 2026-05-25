# PROMPT 15.7A — Hardening Share Links Test Prep

**Fecha:** 2026-05-24
**Rama:** `main`
**Commit base:** `0c1941f` (PROMPT 15.7 — Share links iniciales)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Eliminar el uso de `createServiceClient()` (service role) en las rutas públicas
de share links, reemplazándolo por:
- RPC `SECURITY DEFINER` con `GRANT TO anon` para validar el token (migración local propuesta)
- Bloqueo seguro (503) del endpoint de descarga hasta que se defina el mecanismo de firma de Storage

---

## 2. Problema detectado en PROMPT 15.7

| Archivo | Uso problemático |
|---|---|
| `src/app/compartir/material/[token]/page.tsx` | `createServiceClient()` para resolver token_hash |
| `src/app/api/public/test-prep/[token]/route.ts` | `createServiceClient()` para validar + firmar Storage URL |

`createServiceClient()` en rutas públicas (sin usuario autenticado) viola la
regla de no usar service role en contextos donde una RPC segura es posible
para la parte de validación.

**Además**, la firma de URLs de Storage privado SÍ requiere service role o
auth de usuario — no existe alternativa SQL nativa en Supabase para este paso.

---

## 3. Auditoría DB/RLS/Storage

### Schema `test_prep_share_links`

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | NO |
| document_id | uuid | NO |
| user_id | uuid | NO |
| export_id | uuid | YES |
| token_hash | text | NO |
| label | text | YES |
| allowed_formats | text[] | NO |
| expires_at | timestamptz | YES |
| revoked_at | timestamptz | YES |
| max_downloads | integer | YES |
| download_count | integer | NO |
| created_at | timestamptz | NO |
| last_accessed_at | timestamptz | YES |

### RLS (todas las tablas)

| Tabla | Política | Descripción |
|---|---|---|
| `test_prep_documents` | ALL | `user_id = auth.uid()` — owner-only |
| `test_prep_exports` | ALL | `user_id = auth.uid()` — owner-only |
| `test_prep_share_links` | ALL | `user_id = auth.uid()` — owner-only |

**Resultado:** Anon NO puede leer ninguna tabla → RPC SECURITY DEFINER es necesaria.

### Storage

| Campo | Valor |
|---|---|
| Bucket | `test-prep-exports` |
| Público | `false` ✅ |
| SELECT policy | `foldername(name)[1] = auth.uid()` — owner-only |

**Resultado:** Signed URL desde contexto anon requiere service role — bloqueado.

---

## 4. Estado QA actual

| Campo | Valor |
|---|---|
| `status` | `blueprint_ready` |
| `questions_count` | `0` |
| exports ready | `0` |
| share_links | `0` |

QA real de share links queda pendiente hasta que el usuario complete el flujo
de preguntas + export en la preview.

---

## 5. Migración RPC propuesta

**Archivo:** `supabase/migrations/20260524000001_test_prep_public_share_rpc.sql`

**NO aplicada a STAGING.** Requiere autorización.

### Funciones creadas

| Función | Tipo | Grant |
|---|---|---|
| `profea_resolve_test_prep_share_link(text)` | `SECURITY DEFINER` | `anon, authenticated` |
| `profea_record_test_prep_share_download(uuid)` | `SECURITY DEFINER` | `anon, authenticated` |

**`profea_resolve_test_prep_share_link`** devuelve:
- `link_id`, `document_title`, `subject`, `level`, `export_id`,
  `storage_bucket`, `storage_path`, `expires_at`, `download_count`
- Solo si: token coincide, no revocado, no expirado, doc generado/revisado,
  export listo y no borrado.

**`profea_record_test_prep_share_download`** actualiza:
- `download_count += 1`, `last_accessed_at = now()` (best-effort, solo si activo)

---

## 6. Cambios en rutas públicas

### `src/app/compartir/material/[token]/page.tsx`

| Antes | Después |
|---|---|
| `createServiceClient()` | `createClient()` (anon/user) |
| Queries directas por RLS | `supabase.rpc("profea_resolve_test_prep_share_link")` |
| Fallaba silenciosamente | Maneja: `rpc_unavailable` vs `not_found` |
| Sin mensaje claro | "Link no disponible / requiere activación" |

El botón "Descargar material" apunta a `/api/public/test-prep/[token]`.

### `src/app/api/public/test-prep/[token]/route.ts`

| Antes | Después |
|---|---|
| `createServiceClient()` | `createClient()` (anon/user) |
| Firma Storage URL con service role | **Bloqueado** — retorna 503 |
| Actualizaba download_count | Pendiente (vía RPC cuando se aplique) |

**Estado:** El endpoint valida el token vía RPC (cuando esté aplicada). La
generación de signed URL retorna 503 con mensaje claro:
> "Descarga pública pendiente de activación segura."

---

## 7. Actions privadas

| Action | Auth | Estado |
|---|---|---|
| `createTestPrepShareLink` | `getUser()` + RLS | ✅ Sin cambios |
| `revokeTestPrepShareLink` | `getUser()` + RLS | ✅ Sin cambios |
| `getTestPrepShareLinks` (via `getTestPrepDocument`) | `getUser()` + RLS | ✅ Sin cambios |

**Verificaciones en `createTestPrepShareLink`:**
- No retorna `token_hash`
- No retorna `storage_path`
- No retorna `user_id`
- Valida export DOCX listo antes de crear link
- Valida `status ∈ {generated, reviewed}` antes de crear link
- Valida `questions > 0` antes de crear link

---

## 8. Seguridad

| Check | Resultado |
|---|---|
| `createServiceClient` en rutas públicas | ❌ Eliminado ✅ |
| `token_hash` expuesto al cliente | ❌ No ✅ |
| `storage_path` expuesto al cliente | ❌ No ✅ |
| `user_id` expuesto al cliente | ❌ No ✅ |
| Token plano guardado en DB | ❌ No ✅ |
| Logs de token plano | ❌ No ✅ |
| Gemini / créditos IA | ❌ No ✅ |
| Bucket público | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 10. Estado de deploy

Deploy pendiente — se hará después del commit de documentación.

---

## 11. Bloqueos pendientes

### Bloqueo A — Migración RPC no aplicada

**Estado:** Migración creada localmente.

**Para activar:** Aplicar a STAGING con autorización:
```bash
npx supabase db push --linked
# o selectivamente:
npx supabase db query --linked --file supabase/migrations/20260524000001_test_prep_public_share_rpc.sql
```

Una vez aplicada, la página pública mostrará el material y el botón de descarga
(aunque el botón sigue devolviendo 503 hasta resolver el bloqueo B).

### Bloqueo B — Signed URL sin service role

**Problema:** Supabase Storage no ofrece firma de URLs vía SQL. La firma requiere
un JWT con permisos sobre el objeto (owner auth o service role).

**Opciones pendientes de decisión:**

| Opción | Pro | Contra |
|---|---|---|
| Service role explícito mínimo en endpoint de descarga | Simple, patrón ya usado en el proyecto | Expone service role en ruta pública |
| Pre-firma de URL al crear link (guardada en DB) | No require service role en descarga | URL almacenada en DB, no revo-cable por Storage |
| Edge Function con service role interno | Encapsula service role | Requiere despliegue adicional |

**Recomendación:** Autorizar **service role explícito mínimo** en el endpoint
`/api/public/test-prep/[token]` con validaciones estrictas (token válido,
no revocado, no expirado, export listo). Es el patrón más simple y ya se
usa en el resto del proyecto.

---

## 12. Próximo paso recomendado

**Decisión sobre Bloqueo B:** Autorizar service role mínimo en endpoint de
descarga pública, o elegir la alternativa de pre-firma. Luego:
1. Aplicar migración RPC a STAGING (Bloqueo A)
2. Implementar el mecanismo de firma elegido (Bloqueo B)
3. Ejecutar QA real: crear preguntas → exportar DOCX → crear link → abrir en incógnita → descargar → revocar → verificar que no descarga
