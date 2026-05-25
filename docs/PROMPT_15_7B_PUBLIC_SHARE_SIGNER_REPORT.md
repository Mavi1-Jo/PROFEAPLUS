# PROMPT 15.7B — RPC STAGING + signer mínimo share links

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `80109e8` (PROMPT 15.7A — hardening)
**Commit PROMPT 15.7B:** `ac67b11`
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Completar share links públicos seguros: aplicar la RPC propuesta en STAGING
y habilitar la descarga mediante service role mínimo (autorizado explícitamente)
solo para firmar URLs temporales de Storage privado.

---

## 2. Decisión autorizada

| Uso | Autorizado |
|---|---|
| service_role para validar token | ❌ No — usa RPC anon |
| service_role para listar/revocar links | ❌ No — usa getUser() + RLS |
| service_role para firmar Storage URL en API pública | ✅ Sí — solo en `/api/public/test-prep/[token]`, después de validación RPC |
| service_role en página pública `/compartir/material/[token]` | ❌ No |

---

## 3. Migración RPC aplicada en STAGING

| Campo | Valor |
|---|---|
| Archivo | `supabase/migrations/20260524000001_test_prep_public_share_rpc.sql` |
| Método de aplicación | `npx supabase db query --linked --file` (solo ese archivo) |
| `supabase db push` usado | ❌ No |
| Producción tocada | ❌ No |

### Funciones creadas

| Función | Tipo | Grants |
|---|---|---|
| `profea_resolve_test_prep_share_link(text)` | `SECURITY DEFINER`, `language sql` | `anon, authenticated` |
| `profea_record_test_prep_share_download(uuid)` | `SECURITY DEFINER`, `language sql` | `anon, authenticated` |

### Verificación post-aplicación

```
profea_record_test_prep_share_download → EXISTS ✅
profea_resolve_test_prep_share_link    → EXISTS ✅
grants: anon EXECUTE ✅ | authenticated EXECUTE ✅
```

---

## 4. Cambios en endpoint público

### `/api/public/test-prep/[token]` — flujo implementado

```
1. Recibir token de params
2. Validar longitud mínima
3. sha256(decodeURIComponent(token)) → tokenHash
4. createClient() → supabase.rpc("profea_resolve_test_prep_share_link", { p_token_hash })
5. Si RPC no existe → 503
6. Si RPC sin filas → 404
7. Solo después: createServiceClient() → storage.createSignedUrl(storage_path, 120s)
8. Si firma falla → 500
9. supabase.rpc("profea_record_test_prep_share_download") → best-effort, non-blocking
10. NextResponse.redirect(signedUrl)
```

**No se loggea:** token, tokenHash, storage_path, user_id, signed URL.

---

## 5. Seguridad service role mínimo

| Check | Resultado |
|---|---|
| `createServiceClient` en página pública | ❌ No ✅ |
| `createServiceClient` en actions privadas | ❌ No ✅ |
| `createServiceClient` en API pública | ✅ Solo para `createSignedUrl` |
| Invocado antes de validación RPC | ❌ No ✅ |
| storage_path expuesto al cliente | ❌ No ✅ |
| user_id expuesto al cliente | ❌ No ✅ |
| token_hash expuesto | ❌ No ✅ |
| Token plano guardado | ❌ No ✅ |
| Logs sensibles | ❌ No ✅ |

---

## 6. Variables Vercel Preview

| Variable | Estado en Preview |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Existe (Encrypted, Preview) |

Valor no impreso. Sin cambios requeridos en Vercel.

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 8. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-8og2pecqh-mavi-innovaitions-projects.vercel.app` |
| Target | `null` ✅ |
| Producción tocada | ❌ No ✅ |

---

## 9. QA real

### Estado pre-QA

| Campo | Valor |
|---|---|
| `status` | `blueprint_ready` |
| `questions_count` | `0` |
| `exports` | `0` |
| `share_links` | `0` |

### Pasos pendientes (requieren acción manual en browser)

**Paso 1 — Crear preguntas manuales**

URL:
```
https://profeaplus-8og2pecqh-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da
```

Presionar: **"Crear preguntas manuales de prueba"**

Verificar SQL:
```sql
select status, total_questions from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da';
-- esperado: status = generated, total_questions >= 8

select count(*) from public.test_prep_questions
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da';
-- esperado: >= 8
```

**Paso 2 — Generar DOCX**

Presionar: **"Generar DOCX"**

Verificar SQL:
```sql
select format, status, file_size_bytes from public.test_prep_exports
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da'
order by created_at desc limit 3;
-- esperado: format=docx, status=ready, file_size_bytes > 0
```

**Paso 3 — Crear share link**

Presionar: **"Crear link para estudiantes"**

Verificar SQL:
```sql
select id, export_id, token_hash, expires_at, revoked_at, download_count
from public.test_prep_share_links
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da'
order by created_at desc limit 5;
-- esperado: token_hash exists, export_id not null, revoked_at null
```

**Paso 4 — Probar link en incógnito**

- Copiar link del UI.
- Abrir en ventana incógnita.
- Verificar: página muestra título, asignatura, nivel.
- Presionar "Descargar material" → verifica descarga DOCX.
- Abrir DOCX en Word/LibreOffice.

**Paso 5 — Revocar y verificar bloqueo**

- En UI privada presionar "Revocar".
- Reabrir link en incógnito.
- Verificar: "Link no encontrado, expirado o revocado."

---

## 10. Qué NO se tocó

| Campo | Estado |
|---|---|
| Gemini | ❌ No usado |
| Créditos IA | ❌ No descontados |
| MercadoPago | ❌ No tocado |
| Producción | ❌ No tocada |
| Push | ❌ No hecho |
| Otras migraciones | ❌ No aplicadas |

---

## 11. Riesgos pendientes

| Riesgo | Mitigación |
|---|---|
| Signed URL temporal (120s) puede reutilizarse durante ese tiempo | Aceptable — ventana corta, sin auth en Storage |
| RPC `profea_record_test_prep_share_download` puede fallar sin bloquear descarga | Diseño intencional (best-effort) |
| Token `base64url` de 32 bytes tiene colisión prácticamente nula | sha256(token) como hash — seguro |

---

## 12. Próximo paso recomendado

**QA manual completo:** abrir la preview, completar los 5 pasos del flujo (preguntas → DOCX → share link → incógnito → revocar), y verificar con SQL. Si todo pasa, PROMPT 15.7B queda cerrado y se puede avanzar a PROMPT 15.8 (mejoras UX o nuevas funcionalidades del módulo).
