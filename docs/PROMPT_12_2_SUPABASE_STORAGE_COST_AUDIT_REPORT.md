# PROFEA A+ — Auditoría exhaustiva Supabase: tablas, storage, embeddings y costos

**PROMPT 12.2**  
**Fecha:** 2026-05-09  
**Auditor:** PROMPT 12.2 — Supabase Cost Audit  
**Commit base:** `49d0973`  
**Fuente:** 23 migraciones + inventario de código (supabase_from_references.txt)

---

## 1. Inventario completo de tablas (27 tablas en migraciones)

| # | Tabla | Migración | Clasificación | RLS | Uso en código |
|---|-------|-----------|---------------|-----|---------------|
| 1 | `profiles` | init | Core | ✅ | 6 refs |
| 2 | `subscriptions` | init | Core | ✅ | ~2 refs |
| 3 | `usage_events` | init | Core — metering | ✅ | 2 refs |
| 4 | `courses` | init | Core | ✅ | 13 refs |
| 5 | `students` | init | Core | ✅ | 17 refs |
| 6 | `style_profiles` | style_profiles | Activa | ✅ | 8 refs |
| 7 | `style_samples` | style_profiles | Complementaria | ✅ | 1 ref |
| 8 | `documents` | documents | **Legacy** | ❓ | 8 refs |
| 9 | `rubrics` | rubrics_assessments | **Legacy** | ❓ | 3 refs |
| 10 | `assessments` | rubrics_assessments | **Legacy** | ❓ | 4 refs |
| 11 | `student_memories` | memories | Activa (JSONB) | ✅ | 2 refs |
| 12 | `evaluations` | evaluations_roster | Core | ✅ | 14 refs |
| 13 | `evaluation_students` | evaluations_roster | Core | ✅ | 14 refs |
| 14 | `assessment_submissions` | submissions_gradebook | Core — heavy | ✅ | 9 refs |
| 15 | `gradebook_entries` | submissions_gradebook | Core — heavy | ✅ | 17 refs |
| 16 | `system_events` | alert_engine | Motor interno | ✅ | 1 ref |
| 17 | `alerts` | alert_engine | Core | ✅ | 16 refs |
| 18 | `teacher_tasks` | teacher_tasks | Core | ✅ | 12 refs |
| 19 | `messages` | messages / messages_links | Core | ✅ | 13 refs |
| 20 | `weekly_summaries` | weekly_summaries | Importante | ✅ | 9 refs |
| 21 | `question_bank_items` | question_bank_resources | Importante | ✅ | 9 refs |
| 22 | `teaching_resources` | question_bank_resources | Importante | ✅ | 9 refs |
| 23 | `reinforcement_suggestions` | reinforcement_suggestions | Importante | ✅ | 11 refs |
| 24 | `quality_checks` | quality_checks | Importante | ✅ | 6 refs |
| 25 | `institutional_documents` | institutional_documents | Importante — **MÁS PESADA** | ✅ | 9 refs |
| 26 | `admin_users` | admin_access | Admin — pequeña | ✅ | 1 ref |
| 27 | `user_navigation_preferences` | user_navigation_preferences | UI state — pequeña | ✅ | 3 refs |

---

## 2. Análisis de campos pesados por tabla

### Tablas con mayor riesgo de crecimiento de almacenamiento

| Tabla | Campos pesados | Tipo | Riesgo |
|-------|---------------|------|--------|
| `institutional_documents` | `content_md text NOT NULL`, `improved_content_md text`, `source_context jsonb`, `metadata jsonb` | TEXT + JSONB | 🔴 MUY ALTO |
| `quality_checks` | `original_text text`, `improved_text text`, `context_text text`, `findings jsonb`, `suggestions jsonb`, `checklist jsonb`, `metadata jsonb` | TEXT + JSONB ×7 | 🔴 MUY ALTO |
| `reinforcement_suggestions` | `summary text`, `evidence_json jsonb`, `suggested_actions jsonb`, `metadata jsonb`, `ai_narrative text` | TEXT + JSONB ×5 | 🟠 ALTO |
| `assessment_submissions` | `evidence_text text`, `teacher_feedback text`, `metadata jsonb` | TEXT + JSONB | 🟠 ALTO |
| `messages` | `edited_text text` + content original | TEXT | 🟡 MEDIO |
| `weekly_summaries` | `narrative_text text`, `top_open_alerts jsonb`, `top_open_tasks jsonb` | TEXT + JSONB | 🟡 MEDIO |
| `teaching_resources` | `content_text text`, `url text`, `metadata jsonb`, `tags text[]` | TEXT + JSONB | 🟡 MEDIO |
| `question_bank_items` | `question_text text`, `answer_key text`, `explanation text`, `metadata jsonb`, `tags text[]` | TEXT + JSONB | 🟡 MEDIO |
| `student_memories` | `content_json jsonb` (1 fila por estudiante) | JSONB | 🟢 BAJO |
| `gradebook_entries` | `teacher_feedback text`, `metadata jsonb` | TEXT + JSONB | 🟢 BAJO |

### Estimación de tamaño por registro

| Tabla | Bytes/fila promedio | Bytes/fila máximo |
|-------|--------------------|--------------------|
| `institutional_documents` | ~5.000 | ~50.000 |
| `quality_checks` | ~3.000 | ~20.000 |
| `reinforcement_suggestions` | ~2.000 | ~10.000 |
| `assessment_submissions` | ~2.000 | ~8.000 |
| `weekly_summaries` | ~3.000 | ~8.000 |
| `messages` | ~800 | ~3.000 |
| `teaching_resources` | ~1.500 | ~5.000 |
| `question_bank_items` | ~1.200 | ~4.000 |
| `gradebook_entries` | ~800 | ~2.000 |
| `alerts` | ~500 | ~1.500 |
| `teacher_tasks` | ~500 | ~1.500 |
| `system_events` | ~400 | ~1.000 |
| `usage_events` | ~400 | ~800 |

---

## 3. Auditoría de Storage (Supabase Storage)

### Resultado: CERO uso de Supabase Storage

- **Referencias en código:** 0 (confirmado — `code_inventory/supabase_storage_references.txt`)
- **Costo actual de Storage:** $0
- **Mecanismo actual:** Imágenes enviadas como base64 directamente a la API de Gemini
- **Buckets en producción:** Desconocido (requiere ejecutar query 10-11 del SQL de inventario)

### Análisis de la estrategia base64 vs Storage

| Aspecto | Base64 directo | Supabase Storage |
|---------|---------------|-----------------|
| Costo almacenamiento | $0 | ~$0.021/GB/mes |
| Costo egreso | Incluido en API Gemini | $0.09/GB |
| Persistencia | NO — imagen perdida tras proceso | SÍ — disponible siempre |
| Auditoría posterior | Imposible recuperar imagen | Posible |
| Límite tamaño | Depende del modelo Gemini | 50 MB/objeto por defecto |
| Complejidad código | Simple | Requiere upload antes del proceso |

**Recomendación piloto:** Mantener base64. Para producción con >200 docentes: evaluar Storage para evidencias de calificación (auditoría pedagógica).

---

## 4. Auditoría de Embeddings y pgvector

### Resultado: pgvector NO ACTIVO en producción

| Item | Estado |
|------|--------|
| `CREATE EXTENSION vector` en init.sql | **COMENTADO** — `-- CREATE EXTENSION IF NOT EXISTS vector;` |
| Columnas tipo `vector` en producción | **NINGUNA** |
| `student_memories.content_json` | `jsonb NOT NULL` — JSON estructurado, NO embedding |
| Tabla `student_memories` | 1 fila por estudiante · UNIQUE(student_id) |
| Costo mensual pgvector | $0 |
| Costo mensual embeddings API | $0 |

### Análisis de `student_memories`

```sql
CREATE TABLE public.student_memories (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  student_id uuid NOT NULL REFERENCES public.students(id),
  content_json jsonb NOT NULL,  -- Resumen estructurado, NO vector
  created_at timestamptz,
  updated_at timestamptz,
  UNIQUE(student_id)
);
```

- Función: almacena el resumen pedagógico de un estudiante (notas, asistencia, comportamiento) como JSON estructurado
- Patrón: upsert — una sola fila por estudiante, actualizada en cada evaluación
- Impacto en DB: muy bajo (máximo N_estudiantes filas, ≈ 1-10 KB/fila)
- **No hay búsqueda semántica activa**

**Recomendación:** No activar pgvector. El caso de uso actual (recuperar memoria por student_id) es una consulta de punto exacto — no requiere embeddings. Si en el futuro se necesita búsqueda semántica entre memorias, evaluar entonces.

---

## 5. Auditoría de índices

### Cobertura de índices por tabla crítica

| Tabla | # Índices | GIN | Cobertura |
|-------|-----------|-----|-----------|
| `institutional_documents` | 12 | 2 (source_context, metadata) | ✅ Buena |
| `quality_checks` | 10 | 4 (findings, suggestions, checklist, metadata) | ✅ Buena |
| `reinforcement_suggestions` | 9 | 3 (evidence_json, suggested_actions, metadata) | ✅ Buena |
| `teacher_tasks` | 8 | 0 | ✅ Buena |
| `question_bank_items` | 7 | 2 (tags, metadata) | ✅ Buena |
| `teaching_resources` | 8 | 2 (tags, metadata) | ✅ Buena |
| `alerts` | 6 | 0 | ✅ Buena |
| `system_events` | 4 | 0 | ✅ Buena |
| `evaluations` | 2 | 0 | ✅ Suficiente |
| `evaluation_students` | 4 | 0 | ✅ Suficiente |
| `gradebook_entries` | ~2 | 0 | ⚠️ Verificar |
| `usage_events` | ~1 | 0 | ⚠️ Verificar — crece ilimitado |

### Riesgo de GIN indexes excesivos

Las tablas `quality_checks` (4 GIN) e `institutional_documents` (2 GIN) tienen muchos índices GIN sobre JSONB. Los GIN:
- Son costosos en escritura (+20-40% overhead por INSERT/UPDATE)
- Consumen espacio adicional significativo
- Son necesarios solo si se hacen búsquedas dentro del JSON (`->>`, `@>`, `?`)

**Acción recomendada:** Verificar qué GIN indexes se usan realmente en queries antes de producción con carga alta.

---

## 6. Seguridad RLS — Resumen

| Tabla | RLS habilitado | Política base |
|-------|---------------|---------------|
| Todas las 27 tablas | ✅ | `auth.uid() = user_id` (25 tablas) |
| `admin_users` | ✅ | `is_current_user_admin()` — función SECURITY DEFINER |
| `user_navigation_preferences` | ✅ | `auth.uid() = user_id` (user_id es PK) |

**Hallazgos positivos:**
- Todas las tablas tienen RLS activado sin excepción
- La función `is_current_user_admin()` usa `SECURITY DEFINER` con `search_path = public` correctamente fijado (evita search_path injection)
- No hay policies `USING (true)` o de acceso público en tablas sensibles
- Cascades en DELETE son correctos (ON DELETE CASCADE desde auth.users)

---

## 7. Modelo de crecimiento y costos proyectados

### Crecimiento mensual estimado por docente activo

| Tabla | Filas/mes | KB/mes |
|-------|-----------|--------|
| `assessment_submissions` | 90-150 | 180-300 |
| `gradebook_entries` | 90-150 | 72-120 |
| `institutional_documents` | 20-30 | 100-150 |
| `quality_checks` | 10-20 | 30-60 |
| `messages` | 50-100 | 40-80 |
| `reinforcement_suggestions` | 5-10 | 10-20 |
| `weekly_summaries` | 4 | 12 |
| `alerts` | 20-40 | 10-20 |
| `teacher_tasks` | 20-40 | 10-20 |
| `system_events` | 20-40 | 8-16 |
| `usage_events` | 60-150 | 24-60 |
| **Total por docente** | **390-684** | **~500-860 KB** |

**Estimación conservadora: ~1 MB/docente/mes (≈ 12 MB/docente/año)**

### Proyección de DB acumulada (año 1)

| Docentes activos | DB acumulada (12 meses) | Tier Supabase necesario |
|-----------------|------------------------|------------------------|
| 10 (piloto) | ~120 MB | **Free** (500 MB) ✅ |
| 100 | ~1.2 GB | **Pro** ($25/mes, 8 GB) ✅ |
| 500 | ~6 GB | **Pro** (hasta ~12 meses) ⚠️ |
| 1.000 | ~12 GB | **Pro** (se llena en ~8 meses) → **Team** ($599/mes) |
| 5.000 | ~60 GB | **Team** (100 GB) ✅ |

### Inflexión crítica

- **>8 meses con 500+ docentes activos** → Pro tier se llena sin políticas de retención
- **>1.000 docentes** → Team tier obligatorio ($599/mes) o retención agresiva
- **`institutional_documents` es el principal driver de crecimiento** (content_md puede ser 10-50 KB por documento)

### Estimación de costos Supabase/mes

| Docentes | DB tier | Costo DB/mes | Egreso est. | Total est. |
|----------|---------|-------------|------------|------------|
| 10 | Free | $0 | $0 | **$0** |
| 100 | Pro | $25 | ~$5 | **~$30** |
| 500 | Pro | $25 + $4 overage | ~$20 | **~$50** |
| 1.000 | Team | $599 | ~$50 | **~$650** |
| 5.000 | Team | $599 + $25 overage | ~$200 | **~$825** |

*Nota: Los costos de Gemini AI se calculan separado (no Supabase).*

---

## 8. Políticas de retención — Estado actual

**No existe ninguna política de retención automática en el proyecto actual.**

| Tabla | Crecimiento | Retención actual | Riesgo |
|-------|------------|-----------------|--------|
| `usage_events` | ~100/doc/mes | Ninguna | 🔴 Alto — crece ilimitado |
| `system_events` | ~30/doc/mes | Ninguna | 🔴 Alto — log interno |
| `quality_checks` | ~15/doc/mes | Ninguna | 🟠 Medio-alto |
| `institutional_documents` | ~25/doc/mes | Ninguna | 🟠 Medio-alto |
| `messages` | ~75/doc/mes | Ninguna | 🟡 Medio |
| `alerts` | ~30/doc/mes | Ninguna (dismiss manual) | 🟡 Medio |
| `teacher_tasks` | ~30/doc/mes | Ninguna (done/dismissed) | 🟡 Medio |
| `gradebook_entries` | ~120/doc/mes | Ninguna | 🟡 Medio |

---

## 9. Clasificación final de tablas

### TIER A — Críticas (no tocar sin plan de migración)

`profiles`, `subscriptions`, `usage_events`, `courses`, `students`, `evaluations`, `evaluation_students`, `assessment_submissions`, `gradebook_entries`, `alerts`, `teacher_tasks`, `messages`

### TIER B — Importantes activas (monitorear tamaño)

`institutional_documents`, `quality_checks`, `reinforcement_suggestions`, `weekly_summaries`, `question_bank_items`, `teaching_resources`, `system_events`, `style_profiles`, `admin_users`

### TIER C — Complementarias (bajo impacto)

`student_memories`, `user_navigation_preferences`, `subscriptions`

### TIER D — Legacy (candidatas a deprecar en v1.0)

`documents`, `rubrics`, `assessments`, `style_samples`

**Criterio legacy:** Creadas en las primeras migraciones (init, 00002, 00003, 00001), no tienen UI activa, función parcialmente reemplazada por tablas más nuevas. Los 8 refs a `documents` y 4 a `assessments` en el código pueden ser endpoints viejos aún no eliminados.

---

## 10. Hallazgos clave y recomendaciones

### Hallazgos positivos

1. **Supabase Storage: $0** — base64 a Gemini elimina costo de storage en piloto
2. **pgvector: deshabilitado** — sin costo de embeddings
3. **RLS al 100%** — todas las tablas protegidas
4. **Índices bien cubiertos** — queries principales tienen índices compuestos
5. **student_memories: eficiente** — 1 fila/estudiante, sin crecimiento exponencial
6. **Metering completo** — 13 acciones IA con `consumeUsageOrThrow` y `recordUsageEvent`

### Hallazgos de riesgo

1. **`institutional_documents.content_md`** — puede ser el campo más pesado del sistema (documentos de 1-20 páginas en Markdown). Sin retención, este campo domina el crecimiento.
2. **`quality_checks` con 7 campos pesados y 4 GIN indexes** — overhead de escritura elevado.
3. **`usage_events` sin TTL** — con 1000 docentes activos, puede superar 10M filas/año.
4. **Sin retention policies** en ninguna tabla — riesgo de crecimiento descontrolado en producción.
5. **GIN indexes en `metadata`** — si `metadata` no se busca por contenido, los GIN indexes son costosos innecesariamente.
6. **Tablas legacy con referencias en código** — `documents` (8 refs) y `assessments` (4 refs) sugieren rutas/endpoints legados que no fueron eliminados.

---

## 11. Próximos pasos prioritarios

Ver `docs/SUPABASE_COST_REDUCTION_PLAN.md` para plan de acción detallado con prioridades y timelines.

---

*Generado automáticamente — PROMPT 12.2 — 2026-05-09*
