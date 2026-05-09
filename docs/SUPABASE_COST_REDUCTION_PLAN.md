# PROFEA A+ — Plan de reducción de costos Supabase

**Versión:** 1.0  
**Fecha:** 2026-05-09  
**Basado en:** PROMPT 12.2 — Auditoría exhaustiva Supabase  
**Commit:** `49d0973`

---

## Resumen ejecutivo

| Fase | Docentes objetivo | Acción principal | Impacto en costo |
|------|------------------|-----------------|-----------------|
| **Piloto** | 10-50 | Sin cambios | $0/mes (Free tier) |
| **Lanzamiento** | 100-300 | Retención `usage_events` + limpiar legacy | ~$30/mes (Pro) |
| **Escala** | 300-1000 | Mover `content_md` a Storage + comprimir JSONB | ~$50-100/mes |
| **Producción** | 1000+ | TTL completo + archivado frío | ~$650/mes (Team) |

---

## Prioridad 1 — Sin costo, sin riesgo (hacer antes del lanzamiento)

### P1.1 — Verificar y eliminar GIN indexes innecesarios

**Problema:** `quality_checks` tiene 4 GIN indexes (`findings`, `suggestions`, `checklist`, `metadata`). Si no se hace búsqueda semántica dentro de estos JSONBs, son overhead puro.

**Acción:** Ejecutar en Supabase SQL Editor:
```sql
-- Verificar si estos indexes se usan
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE tablename IN ('quality_checks', 'institutional_documents', 'reinforcement_suggestions')
  AND indexname LIKE '%gin%'
ORDER BY idx_scan ASC;
```

Si `idx_scan = 0` para algún GIN index → dropearlo.

**Ahorro estimado:** 20-40% menos overhead de escritura en tablas afectadas.

---

### P1.2 — ✅ COMPLETADO (2026-05-09) — Eliminar tablas legacy vacías

**Tablas eliminadas:** `documents`, `rubrics`, `assessments`, `style_samples`

**Evidencia:** PROMPT 12.3C confirmó 0 filas en todas. PROMPT 12.4A ejecutó el DROP con migración `20260509000000_drop_empty_legacy_tables.sql`.

**Resultado:** 4 tablas eliminadas en producción. 10 archivos de código actualizados (stubs tipados). FK `evaluations_rubric_id_fkey` eliminada explícitamente. Build ✅ 45 páginas.

---

### P1.3 — Agregar índice en `usage_events(user_id, created_at)`

**Problema:** `usage_events` crece ilimitado (~100 filas/docente/mes) y probablemente se consulta por `user_id` + rango de fechas para metering.

**Acción:**
```sql
CREATE INDEX IF NOT EXISTS idx_usage_events_user_created
  ON public.usage_events (user_id, created_at DESC);
```

**Impacto:** Queries de plan/billing mucho más rápidas sin full scan.

---

### P1.4 — Agregar `updated_at` trigger a tablas que lo falta

Verificar que `gradebook_entries`, `assessment_submissions`, `evaluation_students` tienen triggers de `updated_at`. Si no, agregar para consistencia.

---

## Prioridad 2 — Implementar antes de los 100 docentes (lanzamiento)

### P2.1 — TTL en `usage_events` (90 días activos)

**Problema:** Esta tabla crece indefinidamente. Con 1000 docentes: ~1.2M filas/año. Supabase no cobra por filas sino por bytes, pero cada fila ocupa ~400-800 bytes.

**Solución A (Supabase pg_cron — requiere Pro):**
```sql
-- Crear job diario para archivar usage_events > 90 días
SELECT cron.schedule(
  'purge_old_usage_events',
  '0 3 * * *',
  $$DELETE FROM public.usage_events WHERE created_at < now() - interval '90 days'$$
);
```

**Solución B (sin pg_cron — compatible con Free):**
Agregar endpoint admin `/api/admin/cleanup/usage-events` que se llama desde un cron job externo (GitHub Actions, Vercel cron).

**Ahorro estimado:** 60-80% del tamaño de `usage_events` a largo plazo.

---

### P2.2 — TTL en `system_events` (30 días)

`system_events` es un log interno del motor determinístico. No se muestra en UI. Retener 30 días es suficiente para debugging.

```sql
SELECT cron.schedule(
  'purge_old_system_events',
  '0 4 * * *',
  $$DELETE FROM public.system_events WHERE created_at < now() - interval '30 days'$$
);
```

---

### P2.3 — Archivado de `alerts` y `teacher_tasks` resueltas

Las alertas con `status = 'resolved'` o `status = 'dismissed'` > 60 días no se necesitan en caliente. Las tareas con `status = 'done'` o `status = 'dismissed'` > 60 días tampoco.

**Opción simple:** Agregar columna `archived_at timestamptz` + job de archivado.
**Opción avanzada:** Mover a tabla `*_archive` en schema separado.

**Recomendación para lanzamiento:** Solo agregar `archived_at` y excluirlas de queries activas. El DELETE real puede esperar.

---

## Prioridad 3 — Implementar antes de los 500 docentes (escala)

### P3.1 — Mover `content_md` de `institutional_documents` a Supabase Storage

**Problema:** `institutional_documents.content_md` y `improved_content_md` son los campos más pesados del sistema. Un documento UTP puede tener 5-20 KB de Markdown.

Con 500 docentes × 25 docs/mes × 5 KB = **62.5 MB/mes solo en este campo**.

**Arquitectura propuesta:**
1. Crear bucket privado `institutional-documents` en Supabase Storage
2. Cambiar schema: `content_md text → content_storage_path text`
3. Al crear/editar: subir Markdown a Storage, guardar path en DB
4. Al leer: descargar desde Storage usando signed URL

**Impacto:** DB crece ~5x menos (solo paths en lugar de content completo).

**Costo Storage adicional:** ~$0.021/GB/mes — con 500 docs × 10 KB = 5 MB → $0.0001/mes (despreciable).

---

### P3.2 — Implementar `content_md` con límite de caracteres en calidad

Para `quality_checks.original_text` y `improved_text`, establecer límite en aplicación:
- `original_text`: max 5000 caracteres (truncar si viene de fuente larga)
- `improved_text`: max 7000 caracteres

No requiere migración SQL — es validación en Server Action.

---

### P3.3 — Comprimir `narrative_text` en `weekly_summaries`

El texto narrativo AI de los resúmenes semanales puede ser largo. Limitar a 3000 caracteres en el prompt de generación. Actualmente no hay límite explícito en el prompt.

---

### P3.4 — Archivado de `weekly_summaries` antiguas

Retener 12 meses activos, archivar el resto:
```sql
-- Marcar como archivadas las summaries > 12 meses
UPDATE public.weekly_summaries
SET status = 'archived'
WHERE week_start < now() - interval '12 months'
  AND status != 'archived';
```

Las summaries `archived` pueden excluirse de queries de UI con `WHERE status != 'archived'`.

---

## Prioridad 4 — Optimización avanzada (>1000 docentes / Team tier)

### P4.1 — Particionamiento de `usage_events` por mes

Si `usage_events` supera 10M filas, considerar particionamiento por rango de fecha:
```sql
-- Requiere recrear la tabla con PARTITION BY RANGE
-- Solo necesario con >10M filas
```

### P4.2 — Separar `quality_checks.findings`/`suggestions` a tabla normalizada

Con muchos docentes, los GIN indexes sobre JSONB son costosos. Alternativa: tabla `quality_check_findings(quality_check_id, type, text, severity)` normalizada.

### P4.3 — Capa de cache con Redis para consultas frecuentes

`alerts` y `teacher_tasks` activas se consultan en cada carga del dashboard. Con >500 docentes concurrentes, cache Redis de 60s reduciría carga en Supabase.

### P4.4 — Evaluar activar pgvector para búsqueda semántica de recursos

Solo si hay caso de uso real (ej: "encontrar recursos similares al problema de este estudiante"). No activar por defecto.

---

## Checklist de monitoreo continuo

```
[ ] Revisar tamaño de tablas mensualmente (SQL query 1 del inventario)
[ ] Verificar idx_scan de GIN indexes trimestralmente
[ ] Alertar si usage_events > 500K filas sin TTL activo
[ ] Alertar si institutional_documents > 10K filas sin Storage migration
[x] Revisar tablas legacy: documentar si tienen datos o eliminar — ✅ DONE (PROMPT 12.4A)
[ ] Verificar pg_cron jobs activos después de cada migración de DB
```

---

## SQL de monitoreo rápido (ejecutar en Supabase SQL Editor)

```sql
-- Top 10 tablas por tamaño
SELECT
  c.relname AS tabla,
  pg_size_pretty(pg_total_relation_size(c.oid)) AS total,
  c.reltuples::bigint AS filas_est
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY pg_total_relation_size(c.oid) DESC
LIMIT 10;

-- Tablas legacy eliminadas en PROMPT 12.4A (2026-05-09) — esta query ya no aplica
-- documents, rubrics, assessments, style_samples fueron dropeadas en producción

-- GIN indexes y si se usan
SELECT tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE indexname LIKE '%gin%' OR indexname LIKE '%metadata%'
ORDER BY idx_scan ASC;

-- usage_events: filas totales y más antigua
SELECT count(*), min(created_at) AS mas_antigua, max(created_at) AS mas_nueva
FROM public.usage_events;
```

---

*Generado por PROMPT 12.2 — 2026-05-09*
