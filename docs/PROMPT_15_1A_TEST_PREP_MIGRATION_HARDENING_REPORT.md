# PROMPT 15.1A — Hardening migración Preparación de pruebas

**Fecha:** 2026-05-24  
**Estado:** COMPLETADO ✅  
**Commit previo (base):** `fa11da7 feat: add test prep database schema and storage foundation`

---

## 1. Objetivo

Auditar y corregir inconsistencias entre:
- Diseño maestro (`docs/PROMPT_15_0_TEST_PREP_MASTER_DESIGN.md`)
- Migración SQL local (`supabase/migrations/20260524000000_test_prep_module.sql`)
- Reporte de implementación (`docs/PROMPT_15_1_TEST_PREP_DB_RLS_STORAGE_REPORT.md`)

La migración todavía NO debe aplicarse en STAGING ni producción hasta completar las server actions de PROMPT 15.2.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Commit inicial | `fa11da7` — correcto |
| Working tree | Limpio antes de cambios |
| `.env.local` trackeado | ❌ No |
| `.env` trackeado | ❌ No |
| `supabase/.temp/` trackeado | ❌ No |
| Secrets en archivos trackeados | ❌ Solo referencias documentales seguras |
| STAGING tocado | ❌ No |
| Producción tocada | ❌ No |

---

## 3. Créditos IA

La migración usa los valores correctos del diseño 15.0. El reporte 15.1 tenía un error en `test_prep_generate_variant`.

| Operación | Ahorro | Estándar | Completo | Migración | Reporte 15.1 (antes) | Estado |
|---|---:|---:|---:|---|---|---|
| `test_prep_suggest_blueprint` | 60 | 100 | 180 | ✅ 60/100/180 | ✅ 60/100/180 | OK |
| `test_prep_generate_document` | 280 | 520 | 950 | ✅ 280/520/950 | ✅ 280/520/950 | OK |
| `test_prep_adjust_document` | 100 | 200 | 350 | ✅ 100/200/350 | ✅ 100/200/350 | OK |
| `test_prep_regenerate_section` | 120 | 240 | 420 | ✅ 120/240/420 | ✅ 120/240/420 | OK |
| `test_prep_answer_key_rebuild` | 100 | 180 | 320 | ✅ 100/180/320 | ✅ 100/180/320 | OK |
| `test_prep_generate_variant` | 160 | 300 | 520 | ✅ 160/300/520 | ❌ 220/420/780 | **CORREGIDO en reporte** |

> **Nota sobre model_tier:** `test_prep_generate_document` usa `'premium'` (mayor volumen de texto). Resto usan `'standard'`. Correcto según diseño.

---

## 4. Tipos de preguntas

### Migración (`test_prep_questions.question_type` CHECK constraint)

```sql
check (question_type in (
  'alternatives',
  'true_false',
  'matching',
  'fill_blank',
  'short_answer',
  'long_answer',
  'problem_solving',
  'calculation',
  'reading_comprehension',
  'case_analysis',
  'mixed'
))
```

11 tipos — consistente con diseño 15.0 ✅

### Reporte 15.1 (antes de corrección)

Listaba: `alternativas/verdadero_falso/desarrollo/completion/matching/ordering/calculation/diagram/comprehension/essay/case_analysis`

Errores:
- Nombres en español (deberían ser en inglés)
- Tipos inventados: `ordering`, `diagram`, `essay`, `completion`
- Tipos omitidos: `fill_blank`, `short_answer`, `long_answer`, `problem_solving`, `reading_comprehension`, `mixed`

**CORREGIDO en reporte** — ahora lista los 11 tipos correctos en inglés.

### Tipos no implementados (para referencia futura)

Los siguientes tipos mencionados antes NO existen en la migración actual y NO deben usarse en PROMPT 15.2+:
- `ordering` — ordenamiento de elementos
- `diagram` — completar diagramas
- `essay` — redacción extensa
- `completion` — completar oraciones (cubierto por `fill_blank`)
- `comprehension` — comprensión (cubierto por `reading_comprehension`)

---

## 5. Tablas / Columnas

### 5.1 `level` en `test_prep_documents`

| | Valor |
|---|---|
| Migración | `level text,` — **nullable** |
| Diseño 15.0 | nullable (no tiene `NOT NULL`) |
| Reporte 15.1 (antes) | `NOT NULL` — **error** |
| Corrección | Reporte corregido: `nullable` ✅ |

> Racional: `level` puede omitirse cuando la prueba es transversal a varios niveles o cuando el docente no lo especifica.

### 5.2 `source_week_ids` en `test_prep_documents`

| | Valor |
|---|---|
| Migración | `uuid[] not null default '{}'` |
| Diseño 15.0 | `uuid[]` — implícitamente NOT NULL DEFAULT '{}' |
| Reporte 15.1 (antes) | `nullable` — **error** |
| Corrección | Reporte corregido: `NOT NULL DEFAULT '{}'` ✅ |

> Racional: siempre existe el array (vacío si `source_type = 'manual'`). Nunca NULL — evita chequeos de NULL en server actions.

### 5.3 `calculation_steps` en `test_prep_questions`

| | Valor |
|---|---|
| Migración | `calculation_steps text` |
| Diseño 15.0 | `calculation_steps: string \| null` / `calculation_steps text` |
| Reporte 15.1 (antes) | `jsonb` — **error** |
| Corrección | Reporte corregido: `text` ✅ |

> Racional: texto libre es más simple para export DOCX/PDF y edición manual. JSONB estructurado solo añadiría complejidad sin beneficio real en MVP.

---

## 6. RLS

| Tabla | RLS habilitado | Política FOR ALL |
|---|---|---|
| `test_prep_documents` | ✅ línea 193 | ✅ `USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())` |
| `test_prep_questions` | ✅ línea 272 | ✅ mismo patrón |
| `test_prep_exports` | ✅ línea 338 | ✅ mismo patrón |
| `test_prep_share_links` | ✅ línea 408 | ✅ mismo patrón |

> **Importante para PROMPT 15.2:** RLS protege los datos pero no valida ownership de `course_id` ni `source_plan_id` (son FKs sin validación de propiedad). Las server actions deben verificar explícitamente que `courses.user_id = auth.uid()` y `monthly_plans.user_id = auth.uid()` antes de insertar.

---

## 7. Storage

### 7.1 Bucket

| Campo | Valor |
|---|---|
| ID / Name | `test-prep-exports` |
| `public` | `false` (privado) |
| `file_size_limit` | 20971520 (20 MB) |
| `allowed_mime_types` | `pdf`, `docx` |
| Conflict strategy | `on conflict (id) do update set public = false` (idempotente) |

### 7.2 Riesgo: `file_size_limit` y `allowed_mime_types`

Estos campos existen en Supabase Storage desde la versión `storage-api >= 0.40.0`. Son ampliamente soportados en proyectos Supabase actuales.

**Acción en STAGING:** verificar que el apply no falla con error de columna desconocida. Si falla, simplificar el INSERT a solo `(id, name, public)` y configurar límites desde el dashboard.

### 7.3 Políticas Storage (4)

| Política | Operación | Condición owner |
|---|---|---|
| Users can read own test prep exports | SELECT | `auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text` |
| Users can upload own test prep exports | INSERT | mismo + WITH CHECK |
| Users can update own test prep exports | UPDATE | mismo + WITH CHECK |
| Users can delete own test prep exports | DELETE | mismo |

**Patrón de path correcto:** `{auth.uid()}/{document_id}/{export_id}.{format}`

`storage.foldername(name)` retorna el array de segmentos del path. `[1]` es el primer segmento (1-indexed en Postgres). Ejemplo: para `abc123/doc456/export789.pdf`, `foldername(name)[1] = 'abc123'` = `auth.uid()`. La policy solo permite acceso al propio prefijo del usuario. ✅

---

## 8. Share links

| Check | Resultado |
|---|---|
| Columna `token` existe | ❌ No — solo `token_hash` |
| `token_hash` NOT NULL UNIQUE | ✅ línea 370 |
| UNIQUE index en `token_hash` | ✅ línea 393 |
| Policy pública en `test_prep_share_links` | ❌ No — solo owner-only |
| Policy pública en `test_prep_exports` | ❌ No — solo owner-only |
| Ruta pública futura | Server action con service role, valida `hash(token) == token_hash && !revoked && !expired` |

> El token raw viaja en la URL (`/compartir/material/{token_raw}`). La server action hashea el token con SHA-256 y busca el registro. Nunca se almacena el token raw.

---

## 9. Cambios aplicados

| Archivo | Tipo | Descripción |
|---|---|---|
| `supabase/migrations/20260524000000_test_prep_module.sql` | Sin cambios | La migración era correcta en todos los puntos |
| `docs/PROMPT_15_1_TEST_PREP_DB_RLS_STORAGE_REPORT.md` | **5 correcciones** | Ver detalle abajo |
| `docs/PROMPT_15_1A_TEST_PREP_MIGRATION_HARDENING_REPORT.md` | Nuevo | Este reporte |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado | Nota PROMPT 15.1A |

**Correcciones en reporte 15.1:**
1. `level`: `NOT NULL` → `nullable`
2. `source_week_ids`: `nullable` → `NOT NULL DEFAULT '{}'`
3. `question_type`: tipos incorrectos en español → 11 tipos correctos en inglés
4. `calculation_steps`: `jsonb` → `text`
5. `test_prep_generate_variant`: `220 / 420 / 780` → `160 / 300 / 520`

---

## 10. Validación final

| Check | Resultado |
|---|---|
| `test_prep_generate_variant` en migración: `160/300/520` | ✅ |
| `test_prep_generate_variant` en reporte corregido: `160/300/520` | ✅ |
| Tipos incorrectos (`ordering/diagram/essay/completion`) en reporte | ❌ No existen |
| 11 tipos correctos en migración CHECK constraint | ✅ |
| `level` nullable en migración | ✅ |
| `source_week_ids NOT NULL DEFAULT '{}'` en migración | ✅ |
| `calculation_steps text` en migración | ✅ |
| `ENABLE ROW LEVEL SECURITY` en 4 tablas | ✅ |
| Policy `FOR ALL USING (user_id = auth.uid())` en 4 tablas | ✅ |
| `token_hash` UNIQUE, sin `token` raw | ✅ |
| Bucket `test-prep-exports` privado | ✅ `public = false` |
| 4 políticas storage con `foldername[1] = auth.uid()::text` | ✅ |
| Seed `ai_operation_catalog` 6 operaciones idempotente | ✅ |
| Migración no aplicada en STAGING/producción | ✅ |

---

## 11. Riesgos pendientes

| Riesgo | Probabilidad | Acción |
|---|---|---|
| `file_size_limit`/`allowed_mime_types` no soportados en versión STAGING | Baja (Supabase moderno) | Verificar al hacer `supabase db query --linked --file` en PROMPT 15.2 |
| `storage.foldername` no disponible | Muy baja (función core de Supabase Storage) | Si falla, usar `split_part(name, '/', 1)` como fallback |
| FK `source_plan_id` → `monthly_plans` cascade set null al borrar un plan | Intencional — documentado | Server action debe verificar ownership antes de insertar |

---

## 12. Próximo paso recomendado

**PROMPT 15.2:** Implementar server actions CRUD base para `test_prep_documents` (sin IA, sin storage, sin exports). Antes de implementar las server actions, aplicar la migración en STAGING:

```bash
supabase db query --linked --file supabase/migrations/20260524000000_test_prep_module.sql
```

Verificar que el apply exitoso incluye:
- Bucket `test-prep-exports` creado
- 4 tablas con RLS = true
- 6 entradas en `ai_operation_catalog`
- 4 políticas en `storage.objects`
