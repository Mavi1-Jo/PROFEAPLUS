# PROMPT 15.1 — Migración DB, RLS y Storage para Preparación de pruebas

**Fecha:** 2026-05-24  
**Estado:** COMPLETADO ✅ (local) — pendiente aplicar en STAGING (PROMPT 15.2+)  
**Archivo creado:** `supabase/migrations/20260524000000_test_prep_module.sql`

---

## 1. Objetivo

Crear la migración SQL local completa para el módulo "Preparación de pruebas" diseñado en PROMPT 15.0:
- Storage bucket privado con políticas owner-only
- 4 tablas con RLS habilitado
- Seed del catálogo IA con 6 operaciones
- Sin tocar STAGING, producción, código funcional, UI ni server actions

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Working tree antes de migración | Limpio |
| Tablas dependientes existen | ✅ `courses`, `monthly_plans`, `ai_operation_catalog`, `public.set_updated_at()` |
| Archivo previo en mismo timestamp | ❌ No había — timestamp único `20260524000000` |
| Código funcional tocado | ❌ No |
| Push realizado | ❌ No |

---

## 3. Storage Bucket

| Campo | Valor |
|---|---|
| ID / Name | `test-prep-exports` |
| Public | `false` |
| Límite por archivo | 20 MB (20971520 bytes) |
| MIME permitidos | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| Conflict strategy | `on conflict (id) do update set public = false` (idempotente) |

### Políticas Storage (4)

| Política | Operación | Condición |
|---|---|---|
| Users can read own test prep exports | SELECT | `auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text AND bucket_id = 'test-prep-exports'` |
| Users can upload own test prep exports | INSERT | mismo patrón + `WITH CHECK` |
| Users can update own test prep exports | UPDATE | mismo patrón |
| Users can delete own test prep exports | DELETE | mismo patrón (sin `WITH CHECK`) |

> Patrón de path: `{auth.uid()}/{document_id}/{filename}.{ext}` — el prefijo del folder siempre es el UID del usuario.

---

## 4. Tablas

### 4.1 `public.test_prep_documents`

| Campo clave | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `user_id` | uuid FK auth.users | NOT NULL, cascade delete |
| `title` | text | NOT NULL |
| `subject` | text | NOT NULL |
| `level` | text | nullable |
| `course_id` | uuid FK courses | nullable |
| `source_type` | text | check: `manual/monthly_plan/reinforcement/evaluation` |
| `source_plan_id` | uuid FK monthly_plans | nullable |
| `source_week_ids` | uuid[] | NOT NULL DEFAULT '{}' — semanas seleccionadas del plan |
| `source_reinforcement_id`, `source_evaluation_id` | uuid | nullable — futuros módulos |
| `contents_text` | text | contenido a evaluar |
| `objective_text` | text | objetivo de la prueba |
| `skills_text` | text | habilidades/destrezas |
| `instructions_text` | text | instrucciones para el alumno |
| `study_tips_text` | text | tips de estudio opcionales |
| `credit_mode` | text | check: `ahorro/standard/completo` |
| `question_types` | text[] | tipos seleccionados por el docente |
| `difficulty` | text | check: `easy/mixed/hard` |
| `include_answers` | bool | default `true` |
| `total_questions` | int | `>= 0`, nullable |
| `total_points` | int | `>= 0`, nullable |
| `blueprint_json` | jsonb | estructura propuesta por la IA antes de generar |
| `status` | text | check: `draft/blueprint_ready/generated/reviewed/published/archived` |
| `created_at`, `updated_at` | timestamptz | `now()`, trigger |

**Índices:** user_id+status, user_id+created_at, course_id, source_plan_id, subject.

### 4.2 `public.test_prep_questions`

| Campo clave | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `document_id` | uuid FK test_prep_documents | NOT NULL, cascade delete |
| `user_id` | uuid FK auth.users | NOT NULL, cascade delete |
| `order_index` | int | `>= 0`, default 0 |
| `question_number` | int | `> 0`, NOT NULL |
| `section_label` | text | sección de la prueba |
| `question_text` | text | NOT NULL |
| `question_type` | text | check: 11 tipos (`alternatives`, `true_false`, `matching`, `fill_blank`, `short_answer`, `long_answer`, `problem_solving`, `calculation`, `reading_comprehension`, `case_analysis`, `mixed`) |
| `options` | jsonb | para preguntas de selección múltiple |
| `correct_answer` | text | |
| `explanation` | text | explicación pedagógica |
| `calculation_steps` | text | pasos numerados para `calculation`/`problem_solving` (texto libre, más simple para export DOCX/PDF) |
| `difficulty` | text | check: `easy/medium/hard` |
| `topic` | text | tema específico |
| `skill` | text | habilidad/destreza evaluada |
| `points` | int | `>= 0`, default 1 |
| `created_at`, `updated_at` | timestamptz | trigger |

**Índices:** document_id+order_index, user_id, question_type+difficulty.

### 4.3 `public.test_prep_exports`

| Campo clave | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `document_id` | uuid FK test_prep_documents | NOT NULL, cascade delete |
| `user_id` | uuid FK auth.users | NOT NULL, cascade delete |
| `format` | text | check: `docx/pdf` |
| `storage_bucket` | text | default `test-prep-exports` |
| `storage_path` | text | NOT NULL, UNIQUE index |
| `file_size_bytes` | int | `>= 0`, nullable |
| `created_at` | timestamptz | `now()` |
| `expires_at` | timestamptz | nullable — retención según plan |
| `downloaded_at` | timestamptz | nullable — última descarga |
| `deleted_at` | timestamptz | nullable — soft delete |
| `status` | text | check: `generating/ready/expired/deleted/error` |

**Índices:** document_id, user_id+status, expires_at+status (para cleanup), UNIQUE(storage_path).

### 4.4 `public.test_prep_share_links`

| Campo clave | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `document_id` | uuid FK test_prep_documents | NOT NULL, cascade delete |
| `user_id` | uuid FK auth.users | NOT NULL, cascade delete |
| `export_id` | uuid FK test_prep_exports | nullable — puede apuntar a export específico |
| `token_hash` | text | NOT NULL, UNIQUE — SHA-256 del token; token raw NUNCA almacenado |
| `label` | text | descripción del link |
| `allowed_formats` | text[] | formatos permitidos |
| `expires_at` | timestamptz | nullable — expiración configurable |
| `revoked_at` | timestamptz | nullable — revocación explícita |
| `max_downloads` | int | `>= 0`, nullable — null = sin límite |
| `download_count` | int | `>= 0`, default 0 |
| `created_at` | timestamptz | `now()` |
| `last_accessed_at` | timestamptz | nullable — última descarga por alumno |

**Índices:** UNIQUE(token_hash), document_id, user_id, expires_at+revoked_at, active links (revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())).

---

## 5. RLS

| Tabla | RLS habilitado | Política |
|---|---|---|
| `test_prep_documents` | ✅ | FOR ALL USING/WITH CHECK `user_id = auth.uid()` |
| `test_prep_questions` | ✅ | FOR ALL USING/WITH CHECK `user_id = auth.uid()` |
| `test_prep_exports` | ✅ | FOR ALL USING/WITH CHECK `user_id = auth.uid()` |
| `test_prep_share_links` | ✅ | FOR ALL USING/WITH CHECK `user_id = auth.uid()` |

> **Nota:** No se crea policy pública en `test_prep_exports` ni `test_prep_share_links`. El acceso público futuro (rutas `/compartir/material/[token]`) usará service role en server action, validando `token_hash + expires_at + revoked_at` antes de servir el archivo.

---

## 6. Triggers

| Trigger | Tabla | Función |
|---|---|---|
| `set_test_prep_documents_updated_at` | `test_prep_documents` | `public.set_updated_at()` |
| `set_test_prep_questions_updated_at` | `test_prep_questions` | `public.set_updated_at()` |

> `test_prep_exports` y `test_prep_share_links` no tienen `updated_at` — son registros inmutables (se crean y se marcan como expirados/eliminados con campos dedicados).

---

## 7. Seed AI Operation Catalog

| operation_type | display_name | credits_ahorro / _estimate / _completo |
|---|---|---|
| `test_prep_suggest_blueprint` | Sugerir estructura de prueba | 60 / 100 / 180 |
| `test_prep_generate_document` | Generar prueba completa | 280 / 520 / 950 |
| `test_prep_adjust_document` | Ajustar prueba existente | 100 / 200 / 350 |
| `test_prep_regenerate_section` | Regenerar sección de prueba | 120 / 240 / 420 |
| `test_prep_answer_key_rebuild` | Reconstruir pauta de corrección | 100 / 180 / 320 |
| `test_prep_generate_variant` | Generar variante B de prueba | 160 / 300 / 520 |

Estrategia: `on conflict (operation_type) do update set display_name = excluded.display_name, credits_min = excluded.credits_min, ...` — idempotente, actualiza sin duplicar.

---

## 8. Validación estática (FASE 3)

```
grep -in "create table if not exists public.test_prep_documents|create table if not exists public.test_prep_questions|create table if not exists public.test_prep_exports|create table if not exists public.test_prep_share_links|enable row level security|test_prep_suggest_blueprint|test_prep_generate_document|storage.buckets|test-prep-exports" supabase/migrations/20260524000000_test_prep_module.sql
```

| Check | Resultado |
|---|---|
| 4 tablas con `CREATE TABLE IF NOT EXISTS` | ✅ líneas 113, 214, 294, 359 |
| `ENABLE ROW LEVEL SECURITY` en las 4 tablas | ✅ líneas 193, 272, 338, 408 |
| Políticas owner-only en las 4 tablas | ✅ `USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())` |
| Storage bucket `test-prep-exports` | ✅ línea 44 |
| 4 políticas storage con `foldername[1] = auth.uid()::text` | ✅ líneas 70, 78, 86, 98 |
| Triggers `set_updated_at` | ✅ líneas 203, 282 |
| 6 operaciones IA en seed | ✅ líneas 453, 466, 478, 490, 504, 517 |
| `on conflict (operation_type) do update set` | ✅ línea 528 |
| `on conflict (id) do update set public = false` en bucket | ✅ línea 55 |

---

## 9. Seguridad

| Check | Resultado |
|---|---|
| `service_role` en la migración | ❌ No |
| Secrets en el archivo | ❌ No |
| Token raw en `test_prep_share_links` | ❌ Solo `token_hash` (SHA-256) |
| Policy pública en storage | ❌ `public = false` en el bucket |
| Policy pública en tablas | ❌ Solo owner-only |
| Producción tocada | ❌ No |
| STAGING tocado | ❌ No |
| Push realizado | ❌ No |

---

## 10. Próximos pasos

**PROMPT 15.2:** Server actions base (CRUD) para `test_prep_documents` — sin IA, sin storage, sin exports.
- `createTestPrepDocument(data)` — owner validation via `getUser()` + RLS
- `getTestPrepDocuments(userId)` — lista del usuario autenticado
- `getTestPrepDocument(id)` — detalle con preguntas
- `updateTestPrepDocument(id, data)` — solo dueño
- `deleteTestPrepDocument(id)` — solo dueño, cascade borra preguntas/exports/links
- `duplicateTestPrepDocument(id)` — clona sin preguntas (status: draft)

Antes de implementar PROMPT 15.2: aplicar migración en STAGING con `supabase db query --linked --file`.
