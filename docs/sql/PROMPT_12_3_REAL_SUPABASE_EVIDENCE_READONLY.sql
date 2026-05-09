-- PROFEA A+ — PROMPT 12.3
-- Evidencia real Supabase read-only para auditoría de costos.
-- SOLO SELECT. No modifica datos ni estructura.

-- ============================================================
-- 1. Tamaño real por tabla e índices
-- ============================================================

select
  n.nspname as schema_name,
  c.relname as table_name,
  c.reltuples::bigint as estimated_rows,
  pg_total_relation_size(c.oid) as total_bytes,
  pg_relation_size(c.oid) as table_bytes,
  pg_indexes_size(c.oid) as index_bytes,
  pg_size_pretty(pg_total_relation_size(c.oid)) as total_pretty,
  pg_size_pretty(pg_relation_size(c.oid)) as table_pretty,
  pg_size_pretty(pg_indexes_size(c.oid)) as index_pretty
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p')
order by pg_total_relation_size(c.oid) desc;

-- ============================================================
-- 2. Conteos exactos por tabla principal
-- ============================================================

select 'profiles' as table_name, count(*) as rows from public.profiles
union all select 'subscriptions', count(*) from public.subscriptions
union all select 'usage_events', count(*) from public.usage_events
union all select 'courses', count(*) from public.courses
union all select 'students', count(*) from public.students
union all select 'style_profiles', count(*) from public.style_profiles
union all select 'style_samples', count(*) from public.style_samples
union all select 'documents', count(*) from public.documents
union all select 'rubrics', count(*) from public.rubrics
union all select 'assessments', count(*) from public.assessments
union all select 'student_memories', count(*) from public.student_memories
union all select 'evaluations', count(*) from public.evaluations
union all select 'evaluation_students', count(*) from public.evaluation_students
union all select 'assessment_submissions', count(*) from public.assessment_submissions
union all select 'gradebook_entries', count(*) from public.gradebook_entries
union all select 'system_events', count(*) from public.system_events
union all select 'alerts', count(*) from public.alerts
union all select 'teacher_tasks', count(*) from public.teacher_tasks
union all select 'messages', count(*) from public.messages
union all select 'weekly_summaries', count(*) from public.weekly_summaries
union all select 'question_bank_items', count(*) from public.question_bank_items
union all select 'teaching_resources', count(*) from public.teaching_resources
union all select 'reinforcement_suggestions', count(*) from public.reinforcement_suggestions
union all select 'quality_checks', count(*) from public.quality_checks
union all select 'institutional_documents', count(*) from public.institutional_documents
union all select 'admin_users', count(*) from public.admin_users
union all select 'user_navigation_preferences', count(*) from public.user_navigation_preferences
order by rows desc;

-- ============================================================
-- 3. Índices: tamaño y uso real
-- ============================================================

select
  schemaname,
  relname as table_name,
  indexrelname as index_name,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch,
  pg_size_pretty(pg_relation_size(indexrelid)) as index_size,
  pg_relation_size(indexrelid) as index_bytes
from pg_stat_user_indexes
order by pg_relation_size(indexrelid) desc;

-- ============================================================
-- 4. Índices GIN y JSONB potencialmente costosos
-- ============================================================

select
  sui.schemaname,
  sui.relname as table_name,
  sui.indexrelname as index_name,
  sui.idx_scan,
  pg_size_pretty(pg_relation_size(sui.indexrelid)) as index_size,
  pg_relation_size(sui.indexrelid) as index_bytes,
  pi.indexdef
from pg_stat_user_indexes sui
join pg_indexes pi
  on pi.schemaname = sui.schemaname
 and pi.indexname = sui.indexrelname
where pi.indexdef ilike '%gin%'
   or pi.indexdef ilike '%jsonb%'
   or pi.indexname ilike '%metadata%'
order by sui.idx_scan asc, pg_relation_size(sui.indexrelid) desc;

-- ============================================================
-- 5. Tablas legacy candidatas
-- ============================================================

select 'documents' as table_name, count(*) as rows from public.documents
union all select 'rubrics', count(*) from public.rubrics
union all select 'assessments', count(*) from public.assessments
union all select 'style_samples', count(*) from public.style_samples;

-- ============================================================
-- 6. institutional_documents: estado, antigüedad y largo
-- No exporta contenido real.
-- ============================================================

select
  status,
  risk_level,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest,
  avg(length(coalesce(content_md, '')))::bigint as avg_content_chars,
  max(length(coalesce(content_md, ''))) as max_content_chars,
  avg(length(coalesce(improved_content_md, '')))::bigint as avg_improved_chars,
  max(length(coalesce(improved_content_md, ''))) as max_improved_chars,
  sum(length(coalesce(content_md, '')) + length(coalesce(improved_content_md, ''))) as total_text_chars
from public.institutional_documents
group by status, risk_level
order by rows desc;

-- ============================================================
-- 7. quality_checks: estado, riesgo y largo
-- No exporta contenido real.
-- ============================================================

select
  status,
  risk_level,
  source_type,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest,
  avg(length(coalesce(original_text, '')))::bigint as avg_original_chars,
  max(length(coalesce(original_text, ''))) as max_original_chars,
  avg(length(coalesce(improved_text, '')))::bigint as avg_improved_chars,
  max(length(coalesce(improved_text, ''))) as max_improved_chars,
  sum(length(coalesce(original_text, '')) + length(coalesce(improved_text, ''))) as total_text_chars
from public.quality_checks
group by status, risk_level, source_type
order by rows desc;

-- ============================================================
-- 8. usage_events: crecimiento por mes y tipo
-- ============================================================

select
  date_trunc('month', created_at)::date as month,
  event_type,
  count(*) as rows,
  sum(coalesce(count, 1)) as total_units
from public.usage_events
group by 1, 2
order by month desc, rows desc;

-- ============================================================
-- 9. system_events: crecimiento por mes y tipo
-- ============================================================

select
  date_trunc('month', created_at)::date as month,
  event_type,
  severity,
  count(*) as rows
from public.system_events
group by 1, 2, 3
order by month desc, rows desc;

-- ============================================================
-- 10. alerts por estado y antigüedad
-- ============================================================

select
  status,
  severity,
  alert_type,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest
from public.alerts
group by status, severity, alert_type
order by rows desc;

-- ============================================================
-- 11. teacher_tasks por estado y antigüedad
-- ============================================================

select
  status,
  priority,
  task_type,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest
from public.teacher_tasks
group by status, priority, task_type
order by rows desc;

-- ============================================================
-- 12. messages: conteo y largo agregado
-- No exporta contenido.
-- ============================================================

select
  status,
  message_type,
  tone,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest,
  avg(length(coalesce(edited_text, '')))::bigint as avg_edited_chars,
  max(length(coalesce(edited_text, ''))) as max_edited_chars,
  sum(length(coalesce(edited_text, ''))) as total_edited_chars
from public.messages
group by status, message_type, tone
order by rows desc;

-- ============================================================
-- 13. weekly_summaries: conteo y largo agregado
-- ============================================================

select
  status,
  count(*) as rows,
  min(week_start) as oldest_week,
  max(week_start) as newest_week,
  avg(length(coalesce(narrative_text, '')))::bigint as avg_narrative_chars,
  max(length(coalesce(narrative_text, ''))) as max_narrative_chars,
  sum(length(coalesce(narrative_text, ''))) as total_narrative_chars
from public.weekly_summaries
group by status
order by rows desc;

-- ============================================================
-- 14. assessment_submissions: texto y feedback agregado
-- ============================================================

select
  submission_status,
  grading_status,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest,
  avg(length(coalesce(evidence_text, '')))::bigint as avg_evidence_chars,
  max(length(coalesce(evidence_text, ''))) as max_evidence_chars,
  avg(length(coalesce(teacher_feedback, '')))::bigint as avg_feedback_chars,
  max(length(coalesce(teacher_feedback, ''))) as max_feedback_chars
from public.assessment_submissions
group by submission_status, grading_status
order by rows desc;

-- ============================================================
-- 15. reinforcement_suggestions por fuente y estado
-- ============================================================

select
  source_type,
  status,
  count(*) as rows,
  min(created_at) as oldest,
  max(created_at) as newest,
  avg(length(coalesce(summary, '')))::bigint as avg_summary_chars,
  max(length(coalesce(summary, ''))) as max_summary_chars,
  avg(length(coalesce(ai_narrative, '')))::bigint as avg_narrative_chars,
  max(length(coalesce(ai_narrative, ''))) as max_narrative_chars
from public.reinforcement_suggestions
group by source_type, status
order by rows desc;

-- ============================================================
-- 16. student_memories: tamaño agregado JSONB
-- No exporta contenido.
-- ============================================================

select
  count(*) as rows,
  min(created_at) as oldest,
  max(updated_at) as newest_update,
  avg(pg_column_size(content_json))::bigint as avg_json_bytes,
  max(pg_column_size(content_json)) as max_json_bytes,
  sum(pg_column_size(content_json)) as total_json_bytes,
  pg_size_pretty(sum(pg_column_size(content_json))) as total_json_pretty
from public.student_memories;

-- ============================================================
-- 17. Storage buckets
-- ============================================================

select
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at,
  updated_at
from storage.buckets
order by name;

-- ============================================================
-- 18. Storage objects agregados
-- No exporta nombres de archivos.
-- ============================================================

select
  bucket_id,
  count(*) as object_count,
  sum(coalesce((metadata->>'size')::bigint, 0)) as total_bytes,
  pg_size_pretty(sum(coalesce((metadata->>'size')::bigint, 0))) as total_pretty,
  min(created_at) as oldest_object,
  max(created_at) as newest_object
from storage.objects
group by bucket_id
order by total_bytes desc;

-- ============================================================
-- 19. Extensiones instaladas
-- ============================================================

select
  extname,
  extversion
from pg_extension
order by extname;

-- ============================================================
-- 20. Columnas vector o embedding reales
-- ============================================================

select
  table_schema,
  table_name,
  column_name,
  data_type,
  udt_name
from information_schema.columns
where table_schema = 'public'
  and (
    column_name ilike '%embedding%'
    or column_name ilike '%vector%'
    or udt_name = 'vector'
  )
order by table_name, column_name;
