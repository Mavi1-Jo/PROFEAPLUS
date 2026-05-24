# PROMPT 15.1B — Aplicación STAGING migración Test Prep

**Fecha:** 2026-05-24  
**Estado:** COMPLETADO ✅  
**Commit base:** `239e0fe fix: harden test prep migration before staging`

---

## 1. Objetivo

Aplicar la migración `20260524000000_test_prep_module.sql` exclusivamente en Supabase STAGING (`giasausvuiyuygmiriyn`) y verificar mediante consultas SQL de solo lectura que todos los objetos quedaron creados correctamente.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Commit base | `239e0fe` — correcto |
| Working tree | Limpio antes de cualquier cambio |
| `.env.local` trackeado | ❌ No |
| `.env` trackeado | ❌ No |
| `supabase/.temp/` trackeado | ❌ No |
| Secrets en archivos trackeados | ❌ Solo referencias documentales seguras |

---

## 3. Confirmación de ambiente STAGING

| Check | Resultado |
|---|---|
| Supabase CLI versión | `2.84.4` |
| Ref en `supabase/.temp/project-ref` | `giasausvuiyuygmiriyn` — STAGING ✅ |
| Producción ref | `pajhtlpltxbaobkuxajm` — NO usada |
| `supabase db query --linked -f` disponible | ✅ |

---

## 4. Método de aplicación

**Opción A** — `supabase db query --linked -f`:

```bash
npx supabase db query --linked -f supabase/migrations/20260524000000_test_prep_module.sql
```

Resultado: `"rows": []` — sin errores. Migración aplicada completa.

**Riesgo Storage (PROMPT 15.1A):** `file_size_limit` y `allowed_mime_types` fueron aceptados por STAGING sin error. Las columnas existen en la versión de Storage de STAGING. No fue necesario el fallback simplificado.

---

## 5. Resultado de aplicación

| Check | Resultado |
|---|---|
| Comando ejecutado | `npx supabase db query --linked -f ...20260524000000_test_prep_module.sql` |
| Output | `"rows": []` — sin errores |
| Error de columnas Storage | ❌ No ocurrió |
| Error de tabla existente | ❌ No ocurrió |
| Error de FK | ❌ No ocurrió |
| Error `ai_operation_catalog` inexistente | ❌ No ocurrió |
| Error de policy Storage | ❌ No ocurrió |

---

## 6. Verificación tablas

| Tabla | Existe | RLS activo | Filas |
|---|:---:|:---:|---:|
| `test_prep_documents` | ✅ | ✅ | 0 |
| `test_prep_questions` | ✅ | ✅ | 0 |
| `test_prep_exports` | ✅ | ✅ | 0 |
| `test_prep_share_links` | ✅ | ✅ | 0 |

---

## 7. Verificación RLS / Policies de tablas

| Tabla | Policy | CMD | Resultado |
|---|---|---|---|
| `test_prep_documents` | Users can manage own test prep documents | ALL | ✅ |
| `test_prep_exports` | Users can manage own test prep exports | ALL | ✅ |
| `test_prep_questions` | Users can manage own test prep questions | ALL | ✅ |
| `test_prep_share_links` | Users can manage own test prep share links | ALL | ✅ |

1 sola policy `FOR ALL` por tabla — owner-only. Sin policies públicas. ✅

---

## 8. Verificación columnas críticas

| Tabla | Columna | Tipo | Nullable | Default |
|---|---|---|---|---|
| `test_prep_documents` | `blueprint_json` | jsonb | YES | — |
| `test_prep_documents` | `level` | text | YES | — |
| `test_prep_documents` | `source_week_ids` | ARRAY (uuid[]) | NO | `'{}'::uuid[]` |
| `test_prep_documents` | `user_id` | uuid | NO | — |
| `test_prep_exports` | `storage_path` | text | NO | — |
| `test_prep_exports` | `user_id` | uuid | NO | — |
| `test_prep_questions` | `calculation_steps` | text | YES | — |
| `test_prep_questions` | `user_id` | uuid | NO | — |
| `test_prep_share_links` | `token_hash` | text | NO | — |
| `test_prep_share_links` | `user_id` | uuid | NO | — |

Todos los tipos y constraints coinciden con el diseño 15.0 ✅

---

## 9. Verificación Storage bucket

| Check | Resultado |
|---|---|
| Bucket `test-prep-exports` existe | ✅ |
| `public` | `false` — privado ✅ |
| `file_size_limit` | `20971520` (20 MB) ✅ |
| `allowed_mime_types` | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` ✅ |
| Columnas extendidas soportadas por STAGING | ✅ (riesgo de PROMPT 15.1A no se materializó) |

---

## 10. Verificación Storage policies

| Policy | CMD | Resultado |
|---|---|---|
| Users can delete own test prep exports | DELETE | ✅ |
| Users can read own test prep exports | SELECT | ✅ |
| Users can update own test prep exports | UPDATE | ✅ |
| Users can upload own test prep exports | INSERT | ✅ |

4 políticas owner-only en `storage.objects` para bucket `test-prep-exports`. Sin policies públicas. ✅

---

## 11. Verificación token_hash / Share links

| Check | Resultado |
|---|---|
| `token_hash` existe en `test_prep_share_links` | ✅ |
| `token` raw no existe | ✅ (solo `token_hash` retornado en query) |
| `token_raw` no existe | ✅ |
| `share_token` no existe | ✅ |
| Policy pública en `test_prep_share_links` | ❌ No existe — correcto |

---

## 12. Verificación catálogo créditos IA

| Operación | Ahorro | Estándar | Completo | Active | model_tier |
|---|---:|---:|---:|---|---|
| `test_prep_adjust_document` | 100 | 200 | 350 | ✅ | standard |
| `test_prep_answer_key_rebuild` | 100 | 180 | 320 | ✅ | standard |
| `test_prep_generate_document` | 280 | 520 | 950 | ✅ | **premium** |
| `test_prep_generate_variant` | 160 | 300 | 520 | ✅ | standard |
| `test_prep_regenerate_section` | 120 | 240 | 420 | ✅ | standard |
| `test_prep_suggest_blueprint` | 60 | 100 | 180 | ✅ | standard |

Todos: `has_ahorro_mode = true`, `has_completo_mode = true`, `active = true`, `module = 'Preparación de pruebas'` ✅

Créditos verificados contra diseño 15.0 y migración local — 100% consistentes ✅

---

## 13. Producción

| Check | Resultado |
|---|---|
| Supabase producción `pajhtlpltxbaobkuxajm` tocado | ❌ NO |
| `supabase db push` ejecutado | ❌ NO |
| `vercel --prod` ejecutado | ❌ NO |
| CLI apuntó a producción en algún momento | ❌ NO — ref `giasausvuiyuygmiriyn` confirmado antes de ejecutar |

---

## 14. Errores o correcciones

**Ninguno.** La migración se aplicó sin errores en el primer intento. El riesgo identificado en PROMPT 15.1A (`file_size_limit`/`allowed_mime_types`) no se materializó — las columnas son soportadas en STAGING.

---

## 15. Próximo paso recomendado

**PROMPT 15.2** — Implementar server actions CRUD base para `test_prep_documents` (sin IA, sin storage, sin exports). La base de datos en STAGING está lista para recibir las primeras inserciones.

Recuerdar en server actions:
- Validar ownership de `course_id` → `courses.user_id = auth.uid()`
- Validar ownership de `source_plan_id` → `monthly_plans.user_id = auth.uid()`
- Validar ownership de cada id en `source_week_ids`
- Las FKs en DB no garantizan ownership — debe ser explícito en cada server action
