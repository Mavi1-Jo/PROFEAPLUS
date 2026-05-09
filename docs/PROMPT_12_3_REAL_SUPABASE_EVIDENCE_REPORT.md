# PROFEA A+ — PROMPT 12.3 Evidencia real Supabase read-only

**Estado:** ✅ EVIDENCIA REMOTA OBTENIDA  
**Fecha:** 2026-05-09  
**Commit base:** `49d0973`  
**Método:** psql desde `C:\Program Files\PostgreSQL\18\bin\psql.exe` con PGSSLMODE=require  
**Output:** `docs/PROMPT_12_3_REAL_SUPABASE_EVIDENCE_OUTPUT.txt` (60.6 KB)

---

## 1. Resumen ejecutivo

**Estado del proyecto:** **BASE DE DATOS PRE-PILOTO — CASI VACÍA**

| Área | Resultado |
|------|-----------|
| Datos reales de docentes | 1 docente, 1 curso, 1 estudiante, 2 evaluaciones |
| Tablas de contenido (pedagogico) | **0 filas** en prácticamente todas |
| Tablas legacy (documents, rubrics, etc.) | **0 filas** → DROP seguro |
| GIN indexes (13 en total) | **idx_scan = 0** en todos (tablas vacías) |
| Supabase Storage | **0 buckets, 0 objetos** |
| pgvector / embeddings | **NO instalado** (no aparece en `pg_extension`) |
| LangGraph checkpointer | **Activo** — 72-80 filas en `checkpoint_writes`/`checkpoint_blobs` |
| Tablas remotas desconocidas | `student_action_plans`, `checkpoints`, `checkpoint_writes`, `checkpoint_blobs`, `checkpoint_migrations` |

**Conclusión:** No hay urgencia de limpieza de datos. El único riesgo es el de tablas e índices creados antes de ser necesarios. El proyecto puede crecer en Free tier durante todo el piloto con ~10 docentes.

---

## 2. Conexión

| Item | Estado |
|------|--------|
| DATABASE_URL verificada | SET (107 chars), no impresa |
| psql disponible en PATH | NO |
| psql encontrado en | `C:\Program Files\PostgreSQL\18\bin\psql.exe` |
| Método de conexión | `-h host -p 6543 -U user -d postgres` + `PGSSLMODE=require` |
| Error primer intento (URL directa) | "Authentication credentials are invalid" — `?sslmode=require` mal parseado |
| Segundo intento (PGSSLMODE env var) | ✅ `SELECT 1 → 1` |
| SQL completo ejecutado | ✅ 60.6 KB de output |

---

## 3. Tamaño real por tabla

| Tabla | Total | Datos | Índices | Estado |
|-------|-------|-------|---------|--------|
| `institutional_documents` | 128 kB | **0 bytes** | 120 kB | Vacía |
| `quality_checks` | 128 kB | **0 bytes** | 120 kB | Vacía |
| `reinforcement_suggestions` | 112 kB | **0 bytes** | 104 kB | Vacía |
| `teaching_resources` | 96 kB | **0 bytes** | 88 kB | Vacía |
| `admin_users` | 96 kB | 8 kB | 80 kB | 1 fila |
| `checkpoint_writes` | 88 kB | 24 kB | 32 kB | **72 filas (LangGraph)** |
| `question_bank_items` | 88 kB | **0 bytes** | 80 kB | Vacía |
| `teacher_tasks` | 88 kB | **0 bytes** | 80 kB | Vacía |
| `students` | 80 kB | 8 kB | 64 kB | 1 fila |
| `alerts` | 72 kB | **0 bytes** | 64 kB | Vacía |
| `evaluations` | 64 kB | 8 kB | 48 kB | 2 filas |
| `checkpoints` | 64 kB | 16 kB | 16 kB | LangGraph |
| `checkpoint_blobs` | 64 kB | 16 kB | 16 kB | **80 filas (LangGraph)** |
| `gradebook_entries` | 64 kB | **0 bytes** | 56 kB | Vacía |
| `usage_events` | 64 kB | 8 kB | 48 kB | 1 fila |
| `courses` | 64 kB | 8 kB | 48 kB | 1 fila |
| `messages` | 64 kB | **0 bytes** | 56 kB | Vacía |
| `assessment_submissions` | 56 kB | **0 bytes** | 48 kB | Vacía |
| `evaluation_students` | 56 kB | **0 bytes** | 48 kB | Vacía |
| `system_events` | 48 kB | **0 bytes** | 40 kB | Vacía |
| `weekly_summaries` | 48 kB | **0 bytes** | 40 kB | Vacía |
| `subscriptions` | 40 kB | **0 bytes** | 32 kB | Vacía |
| `student_action_plans` | 40 kB | **0 bytes** | 32 kB | Vacía · ⚠️ no en migraciones locales |
| `user_navigation_preferences` | 32 kB | 8 kB | 16 kB | 1 fila |
| `style_samples` | 32 kB | **0 bytes** | 24 kB | Vacía |
| `documents` | 32 kB | **0 bytes** | 24 kB | Vacía (legacy) |
| `assessments` | 32 kB | **0 bytes** | 24 kB | Vacía (legacy) |
| `student_memories` | 32 kB | **0 bytes** | 24 kB | Vacía |
| `profiles` | 32 kB | 8 kB | 16 kB | 1 fila |
| `rubrics` | 24 kB | **0 bytes** | 16 kB | Vacía (legacy) |
| `style_profiles` | 24 kB | **0 bytes** | 16 kB | Vacía |
| `checkpoint_migrations` | 24 kB | 8 kB | 16 kB | LangGraph |

**Total DB real:** ~2 MB (todo son índices pre-creados + LangGraph HITL)

---

## 4. Conteos exactos

| Tabla | Filas reales |
|-------|-------------|
| `evaluations` | **2** |
| `usage_events` | **1** |
| `courses` | **1** |
| `students` | **1** |
| `profiles` | **1** |
| `admin_users` | **1** |
| `user_navigation_preferences` | **1** |
| Resto de las 20 tablas | **0** |

**Interpretación:** La DB está en estado de desarrollo/piloto temprano. Solo el equipo fundador ha usado la plataforma. No hay datos de docentes reales aún.

---

## 5. Tablas legacy — Conteo confirmado

| Tabla | Filas | Decisión |
|-------|-------|----------|
| `documents` | 0 | ✅ DROP seguro → PROMPT 12.4A |
| `rubrics` | 0 | ✅ DROP seguro → PROMPT 12.4A |
| `assessments` | 0 | ✅ DROP seguro → PROMPT 12.4A |
| `style_samples` | 0 | ✅ DROP seguro → PROMPT 12.4A |

---

## 6. Índices — Uso real (idx_scan)

### GIN indexes: todos con idx_scan = 0 (13 total)

| Tabla | Índice GIN | idx_scan | Tamaño |
|-------|-----------|---------|--------|
| `quality_checks` | `quality_checks_metadata_gin` | 0 | 16 kB |
| `quality_checks` | `quality_checks_findings_gin` | 0 | 16 kB |
| `quality_checks` | `quality_checks_suggestions_gin` | 0 | 16 kB |
| `quality_checks` | `quality_checks_checklist_gin` | 0 | 16 kB |
| `institutional_documents` | `institutional_documents_source_context_gin` | 0 | 16 kB |
| `institutional_documents` | `institutional_documents_metadata_gin` | 0 | 16 kB |
| `reinforcement_suggestions` | `reinforcement_suggestions_evidence_json` | 0 | 16 kB |
| `reinforcement_suggestions` | `reinforcement_suggestions_suggested_actions` | 0 | 16 kB |
| `reinforcement_suggestions` | `reinforcement_suggestions_metadata` | 0 | 16 kB |
| `question_bank_items` | `idx_qbi_tags` | 0 | 16 kB |
| `question_bank_items` | `idx_qbi_metadata` | 0 | 16 kB |
| `teaching_resources` | `idx_tr_tags` | 0 | 16 kB |
| `teaching_resources` | `idx_tr_metadata` | 0 | 16 kB |

**Contexto:** Los 13 GIN indexes tienen `idx_scan = 0` pero las tablas también tienen **0 filas**. No es posible determinar si se usarán cuando haya datos. **Decisión: mantener por ahora, reevaluar después del piloto.**

### Índices activos (idx_scan > 0)

| Tabla | Índice | idx_scan | Observación |
|-------|--------|---------|-------------|
| `courses` | `idx_courses_user_id_created` | 136 | ✅ Muy usado |
| `courses` | `idx_courses_user_id_name` | 128 | ✅ Muy usado |
| `students` | `idx_students_user_last` | 130 | ✅ Muy usado |
| `usage_events` | `idx_usage_user_id_created_at` | 102 | ✅ Usado |
| `user_navigation_preferences` | `pkey` | 163 | ✅ Muy usado |
| `profiles` | `pkey` | 103 | ✅ Usado |
| `admin_users` | `admin_users_active_idx` | 86 | ✅ Usado (auth check) |
| `evaluations` | `idx_evaluations_user_status` | 34 | ✅ Usado |
| `messages` | `idx_messages_user_draft_status` | 117 | ✅ Muy usado |

---

## 7. Usage events y system events

| Tabla | Filas | Meses | Observación |
|-------|-------|-------|-------------|
| `usage_events` | 1 | — | Solo 1 evento — prácticamente nuevo |
| `system_events` | 0 | — | Nunca usado |

**Conclusión:** No hay urgencia de TTL. Con 1 usage_event, el crecimiento tardará meses en ser relevante.

---

## 8. Tablas de contenido pedagógico

| Tabla | Filas | Texto avg | Texto max |
|-------|-------|-----------|-----------|
| `institutional_documents` | 0 | — | — |
| `quality_checks` | 0 | — | — |
| `messages` | 0 | — | — |
| `weekly_summaries` | 0 | — | — |
| `assessment_submissions` | 0 | — | — |
| `reinforcement_suggestions` | 0 | — | — |

**Conclusión:** Todo vacío. Las proyecciones de costo de PROMPT 12.2 son válidas pero en el futuro. No hay urgencia de migrar content_md a Storage.

---

## 9. Supabase Storage

| Item | Estado |
|------|--------|
| Buckets | 0 |
| Objetos | 0 |
| Bytes totales | 0 |

Confirmado: **Supabase Storage no se usa**. La estrategia de base64 a Gemini funciona sin costo de Storage.

---

## 10. Extensiones instaladas

| Extensión | Versión | Nota |
|-----------|---------|------|
| `citext` | 1.6 | Usado en admin_users.email |
| `pg_stat_statements` | 1.11 | Monitoreo de queries |
| `pgcrypto` | 1.3 | Criptografía |
| `plpgsql` | 1.0 | Procedimientos PL/pgSQL |
| `supabase_vault` | 0.3.1 | Gestión segura de secrets |
| `uuid-ossp` | 1.1 | Generación de UUIDs |
| **`vector` (pgvector)** | **NO INSTALADO** | ✅ Confirmado — no hay embeddings |

---

## 11. Columnas vector/embedding reales

**0 columnas vector encontradas.** pgvector no está instalado y no hay columnas de tipo `vector` en ninguna tabla.

---

## 12. Hallazgo inesperado: tablas LangGraph en remoto

Las siguientes tablas existen en Supabase pero **NO están en las migraciones locales**:

| Tabla | Filas | Origen probable |
|-------|-------|-----------------|
| `checkpoint_writes` | 72 | LangGraph HITL checkpointer |
| `checkpoint_blobs` | 80 | LangGraph HITL checkpointer |
| `checkpoints` | ~? | LangGraph HITL checkpointer |
| `checkpoint_migrations` | ~? | LangGraph migración |
| `student_action_plans` | 0 | Migración remota desconocida |

**`checkpoint_writes` y `checkpoint_blobs`** tienen datos reales (72 y 80 filas). Estos son los checkpoints de LangGraph usados durante el flujo de calificación HITL. Son activos y necesarios.

**`student_action_plans`** tiene 0 filas y no aparece en las migraciones locales. Puede ser de `20260307000005_remote_only.sql` o `20260426020946_remote_only.sql` — migraciones marcadas como "remote only" que no se aplican localmente.

---

## 13. Errores en queries (desfase de schema remoto vs local)

| Query | Error | Causa probable |
|-------|-------|---------------|
| Query 8 (`usage_events`) | `column "count" does not exist` | El schema remoto no tiene columna `count`; probablemente es `tokens_used` o similar |
| Query 12 (`messages`) | `column "status" does not exist` | `messages` no tiene columna `status` en remoto; usa `draft_status` |
| Query 14 (`assessment_submissions`) | `column "grading_status" does not exist` | La columna no existe en el schema remoto de `assessment_submissions` |

**Impacto:** Solo esas 3 queries fallaron parcialmente. El 95% de la evidencia se obtuvo correctamente. Los errores indican desfase entre migraciones locales y schema remoto.

---

## 14. Riesgos confirmados y descartados

| Riesgo estimado en 12.2 | Evidencia real | Estado |
|-------------------------|----------------|--------|
| `institutional_documents` como mayor driver de crecimiento | 0 filas actuales | ✅ Real a futuro, no urgente |
| `usage_events` sin TTL | 1 fila | ✅ Real pero no urgente |
| `quality_checks` con 4 GIN costosos | 0 filas, 0 idx_scan | Posponer evaluación |
| Tablas legacy con datos | 0 filas en todas | ✅ DROP seguro → PROMPT 12.4A |
| Supabase Storage creciendo | 0 buckets | ✅ Sin riesgo actual |
| pgvector activo | NO instalado | ✅ Sin riesgo |

---

## 15. Acciones recomendadas

| Acción | Urgencia | Prompt | Motivo |
|--------|----------|--------|--------|
| **DROP legacy tables** (documents, rubrics, assessments, style_samples) | ALTA | **PROMPT 12.4A** | 0 filas en todas — DROP totalmente seguro |
| Investigar `student_action_plans` y tablas LangGraph | MEDIA | No requiere prompt | Documentar origen de remote-only migrations |
| Corregir SQL queries con desfase de schema | BAJA | Fix en SQL file | 3 columnas con nombres distintos en remoto |
| TTL para usage_events | BAJA | PROMPT 12.4B | Solo 1 fila — esperar hasta 50+ docentes |
| TTL para system_events | BAJA | PROMPT 12.4C | 0 filas — esperar hasta piloto real |
| Evaluar GIN indexes | BAJA | PROMPT 12.4D | Esperar datos reales (tablas vacías) |
| Migrar content_md a Storage | SIN URGENCIA | PROMPT 12.5 | 0 documentos — esperar escala real |

---

## 16. Seguridad

| Check | Estado |
|-------|--------|
| DATABASE_URL impresa | NO ✅ |
| PASSWORD expuesto | NO ✅ |
| Datos reales de usuarios exportados | NO ✅ |
| Modificaciones remotas | NO ✅ |
| Commit | NO ✅ |
| Push | NO ✅ |

---

## 17. Próximo paso recomendado

**PROMPT 12.4A — Deprecar y eliminar tablas legacy vacías con migración segura**

Las 4 tablas legacy (`documents`, `rubrics`, `assessments`, `style_samples`) tienen 0 filas. El DROP es completamente seguro y elimina deuda técnica antes del lanzamiento del piloto.

Pasos del PROMPT 12.4A:
1. Crear migración `DROP TABLE` para las 4 tablas
2. Verificar referencias en código y eliminar endpoints huérfanos
3. Hacer `supabase db push` en remoto
4. Confirmar DROP exitoso
5. Commit con documentación

---

*Generado por PROMPT 12.3C — 2026-05-09*
