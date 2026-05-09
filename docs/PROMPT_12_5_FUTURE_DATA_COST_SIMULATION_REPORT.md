# PROFEA A+ — PROMPT 12.5 Simulación futura de costos y rediseño preventivo de datos

**Fecha:** 2026-05-09  
**Estado:** ✅ Análisis completado  
**Commit base:** `05a3772`  
**Fuente:** 24 migraciones + src/app/actions/ + evidencia remota PROMPT 12.3C  
**Metodología:** Análisis prospectivo — base actual pre-piloto, riesgo futuro proyectado

---

## 1. Resumen ejecutivo

| Ítem | Valor |
|------|-------|
| Estado actual | Pre-piloto, DB casi vacía |
| Riesgo de costo HOY | **Bajo** — Free tier cómodo |
| Riesgo sin optimización a 100 docentes | **Medio** — Pro tier necesario, costos controlados |
| Riesgo sin optimización a 500 docentes | **Alto** — crecimiento descontrolado en 2-3 tablas |
| Riesgo sin optimización a 1000+ docentes | **Crítico** — `institutional_documents` y `quality_checks` se convierten en cuellos de botella |
| Tablas con mayor riesgo futuro | `institutional_documents`, `quality_checks`, `usage_events`, `assessment_submissions` |
| Campos críticos | `content_md`, `improved_content_md`, `original_text`, `improved_text`, `evidence_text` |
| Storage activo ahora | No — 0 buckets, 0 objetos |
| Embeddings activos ahora | No — pgvector no instalado |
| Acción urgente antes de piloto | Límites de caracteres en acciones IA (sin migración, solo código) |
| Acción urgente antes de 100 docentes | TTL para `usage_events`, `system_events`, `quality_checks` draft |

---

## 2. Diferencia entre estado actual y riesgo futuro

### Estado real hoy (pre-piloto)

| Tabla | Filas remotas | Tamaño datos |
|-------|:---:|---:|
| `institutional_documents` | 0 | 0 bytes |
| `quality_checks` | 0 | 0 bytes |
| `reinforcement_suggestions` | 0 | 0 bytes |
| `assessment_submissions` | 0 | 0 bytes |
| `gradebook_entries` | 0 | 0 bytes |
| `usage_events` | 1 | 8 kB |
| Total DB significativa | — | ~100 kB útiles |

### Por qué la DB actual no refleja el riesgo futuro

El diseño actual almacena texto completo generado por IA en Postgres sin límites, sin TTL y sin estrategia de archivo. Esto es invisible hoy porque la DB está vacía. Cuando el piloto escale, cada docente activo añadirá entre 1-5 MB/mes dependiendo de uso. El problema no es el costo hoy — es que el diseño actual no tiene válvulas de escape.

---

## 3. Datos clasificados por valor

| Categoría | Ejemplos | Valor futuro | Riesgo costo | Estrategia |
|-----------|---------|:---:|:---:|---------|
| **Datos core operativos** | profiles, courses, students, subscriptions | Alto | Bajo | MANTENER EN POSTGRES |
| **Datos pedagógicos aprobados** | gradebook_entries, evaluations publicadas | Alto | Bajo-Medio | MANTENER EN POSTGRES |
| **Borradores IA (draft)** | quality_checks status=draft, institutional_documents status=draft | Bajo | Alto | ELIMINAR TRAS 30-60 DÍAS |
| **Textos originales revisados** | quality_checks.original_text aplicado | Medio | Alto | GUARDAR PREVIEW + HASH, ELIMINAR COMPLETO TRAS APLICAR |
| **Textos mejorados por IA** | quality_checks.improved_text, institutional_documents.improved_content_md | Medio | Alto | GUARDAR SOLO SI STATUS=APPLIED; ELIMINAR DRAFT TRAS 60D |
| **Mensajes a apoderados** | messages (texto editado/enviado) | Alto (trazabilidad) | Bajo | MANTENER EN POSTGRES CON LÍMITE 2000 chars |
| **Informes de estudiantes** | institutional_documents aprobados | Alto (evidencia legal) | Alto | MOVER A STORAGE PRIVADO TRAS APROBAR |
| **Documentos escolares** | institutional_documents tipo utp_report, course_report | Alto | Alto | MOVER A STORAGE PRIVADO |
| **Evaluaciones y notas** | evaluations, gradebook_entries publicadas | Muy Alto | Bajo | MANTENER EN POSTGRES |
| **Rendiciones / submissions** | assessment_submissions con evidence_text | Medio | Medio | MANTENER EN POSTGRES CON LÍMITE 3000 chars |
| **Alertas y tareas** | alerts, teacher_tasks activos | Alto | Bajo | MANTENER, ARCHIVAR RESUELTOS >60D |
| **Resúmenes semanales** | weekly_summaries | Medio | Medio | MANTENER 12 MESES, ARCHIVAR RESTO |
| **Logs técnicos** | system_events | Bajo | Medio | ELIMINAR POR SEVERIDAD (30-365D) |
| **Eventos de uso/billing** | usage_events | Medio (billing) | Alto | AGREGAR MENSUALMENTE, DETALLE 90D |
| **Metadata JSONB pequeña** | evaluations.metadata, teacher_tasks.metadata | Bajo | Bajo | NO ACCIÓN — tamaño controlado |
| **Evidencia JSONB pesada** | reinforcement_suggestions.evidence_json, quality_checks.findings | Bajo | Alto | RESUMIR — referencias por ID, no copias |
| **Archivos adjuntos** | ninguno ahora — futuro: DOCX, PDF | Alto | Alto | MOVER A STORAGE |
| **Embeddings / memorias** | student_memories.content_json (JSONB, no vector) | Medio | Bajo ahora | NO ACTIVAR pgvector en free |
| **LangGraph checkpoints** | checkpoint_writes, checkpoint_blobs | Sistema — no tocar | Bajo ahora | NO TOCAR |

---

## 4. Auditoría prospectiva por tabla

| Tabla | Propósito | Campos pesados | Crecimiento esperado | Riesgo costo futuro | Recomendación |
|-------|-----------|---------------|:---:|:---:|--------------|
| `profiles` | Perfil docente | — | 1 fila/docente → estable | 🟢 Bajo | MANTENER EN POSTGRES |
| `subscriptions` | Billing/plan | — | 1 fila/docente → estable | 🟢 Bajo | MANTENER EN POSTGRES |
| `usage_events` | Metering AI | `meta jsonb` | ~200 filas/docente/mes | 🟠 Alto | AGREGAR MENSUALMENTE, TTL 90D |
| `courses` | Estructura pedagógica | — | ~4 filas/docente → estable | 🟢 Bajo | MANTENER EN POSTGRES |
| `students` | Roster | `notes text` | ~120 filas/docente → estable | 🟢 Bajo | MANTENER EN POSTGRES |
| `style_profiles` | Estilo redacción docente | `style_summary jsonb` | 1 activo/docente → estable | 🟢 Bajo | MANTENER EN POSTGRES |
| `student_memories` | Memoria contextual IA | `content_json jsonb` | 1 fila/estudiante → estable | 🟢 Bajo | MANTENER; LIMITAR JSONB A 2KB |
| `evaluations` | Estructura evaluaciones | `oa_codes jsonb`, `metadata jsonb` | ~8 filas/docente/mes | 🟢 Bajo | MANTENER EN POSTGRES |
| `evaluation_students` | Roster por evaluación | `metadata jsonb` | ~960 filas/docente/mes | 🟡 Medio | MANTENER; metadata=`{}` por defecto es OK |
| `assessment_submissions` | Entrega y corrección | `evidence_text text`, `teacher_feedback text`, `metadata jsonb` | ~300 filas/docente/mes | 🟠 Alto | LIMITAR evidence_text 3000 chars |
| `gradebook_entries` | Libro de notas | `teacher_feedback text`, `metadata jsonb` | ~960 filas/docente/mes | 🟡 Medio | MANTENER; metadata rastreable AI provenance |
| `system_events` | Log motor pedagógico | `metadata jsonb` | ~100/docente/mes, sin TTL | 🟠 Alto | TTL: info 30D, warning 90D, critical 365D |
| `alerts` | Alertas activas | `metadata jsonb` | ~10 activas/docente → flujo | 🟢 Bajo | ARCHIVAR RESUELTOS >60D |
| `teacher_tasks` | Tareas docente | `metadata jsonb` | ~20 activas/docente → flujo | 🟢 Bajo | ARCHIVAR DONE >60D |
| `messages` | Mensajes a apoderados | `edited_text text` | ~30 filas/docente/mes | 🟡 Medio | LIMITAR edited_text 2000 chars |
| `weekly_summaries` | Resumen semanal | `narrative_text text`, `summary_text text`, `source_snapshot jsonb` | 4 filas/docente/mes | 🟡 Medio | ARCHIVAR >12 MESES; limitar narrative 2000 chars |
| `question_bank_items` | Banco preguntas | `question_text`, `answer_key`, `explanation`, `metadata jsonb` | ~20 items/docente/mes | 🟡 Medio | MANTENER; limitar question_text 1000 chars |
| `teaching_resources` | Recursos pedagógicos | `content_text text`, `metadata jsonb` | ~20 recursos/docente/mes | 🟡 Medio | LIMITAR content_text 2000 chars |
| `reinforcement_suggestions` | Sugerencias apoyo | `evidence_json jsonb`, `ai_narrative text`, `suggested_actions jsonb`, `metadata jsonb` | ~20/docente/mes | 🟠 Alto | RESUMIR evidence_json a refs IDs; limitar ai_narrative 1500 chars |
| `quality_checks` | Revisor pedagógico | `original_text text NOT NULL`, `improved_text text`, `context_text text`, `findings jsonb`, `suggestions jsonb`, `checklist jsonb`, `metadata jsonb` | ~20/docente/mes | 🔴 Muy Alto | TTL 90D drafts; limit original_text 5000 chars; DROP 4 GIN indexes |
| `institutional_documents` | Documentos escolares | `content_md text NOT NULL`, `improved_content_md text`, `source_context jsonb`, `teacher_notes text`, `metadata jsonb` | ~10/docente/mes | 🔴 Muy Alto | Limitar content_md 10KB; mover aprobados a Storage; TTL drafts 30D |
| `admin_users` | Admins sistema | — | <10 filas total | 🟢 Bajo | NO ACCIÓN |
| `user_navigation_preferences` | Estado UI | `expanded_groups jsonb` | 1 fila/docente → estable | 🟢 Bajo | NO ACCIÓN |
| `student_action_plans` | Planes acción (LangGraph) | desconocido | Depende de LangGraph | ⚠️ Indefinido | NO TOCAR |
| `checkpoints` | LangGraph state | binario | Depende de LangGraph | ⚠️ Indefinido | NO TOCAR |
| `checkpoint_writes` | LangGraph WAL | binario | Depende de LangGraph | ⚠️ Indefinido | NO TOCAR |
| `checkpoint_blobs` | LangGraph blobs | binario | Depende de LangGraph | ⚠️ Indefinido | NO TOCAR |
| `checkpoint_migrations` | LangGraph versiones | — | Estable | 🟢 Bajo | NO TOCAR |

---

## 5. Campos de alto riesgo

| Tabla | Campo | Tipo | Riesgo | Problema futuro | Acción recomendada |
|-------|-------|------|:---:|----------------|-------------------|
| `institutional_documents` | `content_md` | `text NOT NULL` | 🔴 Muy Alto | 5-50 KB por fila × millones de filas | LIMITAR_CARACTERES (10.000) + MOVER_A_STORAGE en approved |
| `institutional_documents` | `improved_content_md` | `text` | 🔴 Muy Alto | Duplica o supera content_md | GUARDAR_SOLO_FINAL_APROBADO; BORRAR_BORRADORES_ANTIGUOS |
| `institutional_documents` | `source_context` | `jsonb` | 🟠 Alto | Snapshot de datos al momento de generación — puede ser grande | RESUMIR_ANTES_DE_GUARDAR (refs por ID) |
| `quality_checks` | `original_text` | `text NOT NULL` | 🔴 Muy Alto | Full text del documento revisado — duplica contenido de otra tabla | LIMITAR_CARACTERES (5.000) + GUARDAR_HASH |
| `quality_checks` | `improved_text` | `text` | 🔴 Muy Alto | Full text mejorado — solo tiene valor si fue aplicado | GUARDAR_SOLO_FINAL_APROBADO; BORRAR_BORRADORES_ANTIGUOS |
| `quality_checks` | `findings` | `jsonb NOT NULL` | 🟠 Alto | Array de hallazgos con texto completo | RESUMIR — max 5 findings de max 200 chars c/u |
| `quality_checks` | `suggestions` | `jsonb NOT NULL` | 🟠 Alto | Array de sugerencias con texto completo | RESUMIR — max 5 suggestions de max 200 chars c/u |
| `quality_checks` | `checklist` | `jsonb NOT NULL` | 🟡 Medio | Checklist de ítems pedagógicos | LIMITAR_CARACTERES — max 20 items |
| `reinforcement_suggestions` | `evidence_json` | `jsonb NOT NULL` | 🟠 Alto | Copia de datos de gradebook y submissions | RESUMIR — reemplazar por refs de IDs + métricas |
| `reinforcement_suggestions` | `ai_narrative` | `text` | 🟠 Alto | Narrativa IA generada completa | LIMITAR_CARACTERES (1.500 chars) |
| `assessment_submissions` | `evidence_text` | `text` | 🟡 Medio | Texto de evidencia del alumno — puede ser largo | LIMITAR_CARACTERES (3.000 chars) |
| `weekly_summaries` | `narrative_text` | `text` | 🟡 Medio | Narrativa semanal IA | LIMITAR_CARACTERES (2.000 chars) |
| `weekly_summaries` | `source_snapshot` | `jsonb NOT NULL` | 🟠 Alto | Snapshot completo de alertas/tareas al momento — redundante | RESUMIR — guardar solo IDs + conteos |
| `usage_events` | `meta` | `jsonb` | 🟡 Medio | Metadata de cada llamada IA — crece infinito | AGREGAR_RETENTION_POLICY (90D) |
| `system_events` | `metadata` | `jsonb` | 🟡 Medio | Log con contexto de eventos — sin TTL | AGREGAR_RETENTION_POLICY (por severity) |
| `messages` | `edited_text` | `text` | 🟡 Medio | Versión IA editada del mensaje | LIMITAR_CARACTERES (2.000 chars) |
| `teaching_resources` | `content_text` | `text` | 🟡 Medio | Contenido completo del recurso | LIMITAR_CARACTERES (2.000 chars) |
| `question_bank_items` | `explanation` | `text` | 🟢 Bajo | Explicación de respuesta | LIMITAR_CARACTERES (1.000 chars) |
| `gradebook_entries` | `metadata` | `jsonb` | 🟢 Bajo | Provenance IA — pequeño | NO_ACCION — uso previsto y controlado |

---

## 6. Simulación de crecimiento

### Supuestos por docente activo

| Variable | Escenario Normal | Escenario Intensivo |
|----------|:---:|:---:|
| Cursos | 4 | 4 |
| Estudiantes | 120 | 120 |
| Evaluaciones/mes | 8 | 8 |
| Submissions/mes | 120–300 | 300–600 |
| Mensajes/mes | 30 | 90 |
| Documentos escolares/mes | 10 | 30 |
| Quality checks/mes | 20 | 60 |
| Reforzamientos/mes | 20 | 60 |
| Recursos pedagógicos/mes | 20 | 60 |
| Resúmenes semanales/mes | 4 | 4 |
| Usage events/mes | 100–300 | 500–1.000 |
| System events/mes | 50–200 | 200–1.000 |

### Estimación de bytes por tabla por docente por mes

| Tabla | Normal (bytes) | Intensivo (bytes) |
|-------|---:|---:|
| `institutional_documents` (sin límite) | 230.000 | 690.000 |
| `quality_checks` (sin límite) | 160.000 | 480.000 |
| `assessment_submissions` | 480.000 | 960.000 |
| `gradebook_entries` | 768.000 | 768.000 |
| `reinforcement_suggestions` | 40.000 | 120.000 |
| `weekly_summaries` | 12.000 | 12.000 |
| `messages` | 15.000 | 45.000 |
| `usage_events` (sin TTL) | 80.000 | 400.000 |
| `system_events` (sin TTL) | 40.000 | 400.000 |
| Otros (alerts, tasks, evaluations...) | 100.000 | 150.000 |
| **Total/docente/mes** | **~1,9 MB** | **~4,9 MB** |
| **Total/docente/año** | **~23 MB** | **~59 MB** |

### Proyección de crecimiento total de DB

| Docentes | Escenario | Filas/mes | Textos largos/mes | DB mensual estimada | DB anual estimada | Riesgo |
|---:|---|---:|---:|---:|---:|:---:|
| 10 | Normal | ~45.000 | ~300 docs+QC | ~19 MB | ~230 MB | 🟢 Bajo |
| 10 | Intensivo | ~80.000 | ~900 docs+QC | ~49 MB | ~590 MB | 🟡 Medio |
| 100 | Normal | ~450.000 | ~3.000 docs+QC | ~190 MB | ~2,3 GB | 🟡 Medio |
| 100 | Intensivo | ~800.000 | ~9.000 docs+QC | ~490 MB | ~5,9 GB | 🟠 Alto |
| 500 | Normal | ~2.250.000 | ~15.000 docs+QC | ~950 MB | ~11,5 GB | 🟠 Alto |
| 500 | Intensivo | ~4.000.000 | ~45.000 docs+QC | ~2,5 GB | ~30 GB | 🔴 Crítico |
| 1.000 | Normal | ~4.500.000 | ~30.000 docs+QC | ~1,9 GB | ~23 GB | 🟠 Alto |
| 1.000 | Intensivo | ~8.000.000 | ~90.000 docs+QC | ~4,9 GB | ~59 GB | 🔴 Crítico |
| 5.000 | Normal | ~22.500.000 | ~150.000 docs+QC | ~9,5 GB | ~115 GB | 🔴 Crítico |
| 5.000 | Intensivo | ~40.000.000 | ~450.000 docs+QC | ~24,5 GB | ~294 GB | 🔴 Crítico |

### Contexto de precios Supabase (referencia aproximada)

| Plan | DB incluida | Precio extra | Rompe en |
|------|---:|---:|---:|
| Free | 500 MB | No disponible | 10 docentes × ~2-3 meses |
| Pro ($25/mes) | 8 GB | ~$0,125/GB/mes | ~350 docentes normales/año |
| Team ($599/mes) | 100 GB | ~$0,125/GB/mes | Cubre 4.000+ docentes normales |

*Todos los valores son simulaciones para decisiones de arquitectura. No son exactos.*

---

## 7. Riesgo por número de docentes

| Escala | Riesgo sin optimizar | Riesgo con optimizaciones P1+P2 | Supabase tier |
|--------|:---:|:---:|:---:|
| 10 docentes (piloto) | 🟢 Bajo | 🟢 Bajo | Free |
| 50 docentes | 🟢 Bajo | 🟢 Bajo | Free / Pro (por features, no por costo) |
| 100 docentes | 🟡 Medio | 🟢 Bajo | Pro |
| 300 docentes | 🟠 Alto | 🟡 Medio | Pro |
| 500 docentes | 🔴 Crítico | 🟡 Medio | Pro + Storage |
| 1.000 docentes | 🔴 Crítico | 🟠 Alto | Pro + Storage + optimización |
| 5.000 docentes | 🔴 Crítico | 🟡 Medio | Team + Storage + full optimización |

---

## 8. Diseño recomendado: Postgres vs Storage

| Tipo de dato | Ubicación recomendada | Motivo |
|---|---|---|
| IDs, relaciones, FKs | Postgres | Core del modelo relacional |
| Estados, flags, métricas | Postgres | Consultas frecuentes, tamaño mínimo |
| Notas cortas (<500 chars) | Postgres | Acceso inline sin overhead |
| Texto pedagógico aprobado (<2KB) | Postgres con límite | Acceso rápido, tamaño controlado |
| Texto completo de documentos aprobados (>2KB) | Storage privado | Evita overhead de TOAST, más barato |
| DOCX/PDF exportados | Storage privado | Nunca deben estar en Postgres |
| Imágenes adjuntas | Storage privado (futuro) | Ahora: base64 a Gemini — sin persistencia |
| Embeddings/vectores | pgvector (solo pagados) | Solo cuando haya caso de uso real |
| Borradores IA no aplicados | Postgres con TTL agresivo | Se eliminan solos — no crecen |
| Logs técnicos | Postgres con TTL | Sistema de log — no son datos de negocio |
| LangGraph checkpoints | Postgres — NO TOCAR | Sistema externo gestionado |

---

## 9. Estrategia recomendada de embeddings

- **Activar ahora:** NO
- **Activar en plan gratis:** NO — overhead significativo sin caso de uso probado
- **Cuándo activar:** Solo cuando haya búsqueda semántica real necesaria (búsqueda de recursos similares, memoria de estudiantes similar a otro)
- **Qué embeddear:** Solo resúmenes compactos aprobados (<500 chars) — NO documentos completos
- **Estrategia recomendada:**
  1. Crear tabla `teacher_memory_summaries` con resúmenes de max 300 chars por estudiante
  2. Embeddear solo esa tabla, solo para planes pagados
  3. Limpiar embeddings obsoletos mensualmente
  4. Presupuesto: máx $0.0001/1.000 tokens (Gemini Embeddings)
- **Riesgo si se activan mal:** Con 500 docentes × 120 estudiantes × 12KB/embedding = 720 MB solo en vectores. Sin TTL, crece indefinidamente. pgvector también tiene overhead de índice HNSW (~100MB adicionales por 50K vectores)

---

## 10. Rediseño recomendado por tabla

### `institutional_documents`

**Problema actual:** `content_md` (TEXT NOT NULL) + `improved_content_md` (TEXT) guardan el documento completo en Postgres. Promedio 5-50KB por fila. Sin TTL para borradores.

**Rediseño propuesto (Fase B/C):**

Postgres mantiene:
- id, user_id, course_id, student_id, evaluation_id, document_type, title, objective, audience
- status, risk_level, approved_at, created_at, updated_at
- `content_preview` TEXT — primeros 500 chars (para mostrar en listas sin descargar todo)
- `content_hash` TEXT — SHA256 del contenido completo (integridad)
- `storage_path` TEXT — ruta en Storage cuando está aprobado
- `char_count` INTEGER — longitud del contenido original
- metadata JSONB pequeño (sin source_context completo)

Storage privado guarda:
- `content_md` completo cuando `status = 'approved'`
- `improved_content_md` completo si fue aplicado
- Exportaciones DOCX/PDF

TTL:
- `status = 'draft'` sin actividad > 30 días → archivar automáticamente
- `status = 'archived'` > 180 días → eliminar de Postgres y Storage

**Ahorro estimado:** 80% menos datos por fila en Postgres.

---

### `quality_checks`

**Problema actual:** Guarda texto original completo + texto mejorado completo + 4 campos JSONB pesados. 4 GIN indexes nunca usados (idx_scan=0). Sin TTL.

**Rediseño propuesto (Fase A/B):**

Inmediato (sin migración):
- Limitar `original_text` a 5.000 chars en la Server Action antes de insertar
- Limitar `improved_text` a 5.000 chars
- Limitar `context_text` a 2.000 chars

Migración posterior (Fase B):
- Añadir `expires_at timestamptz` — draft: 60D; reviewed: 180D; applied: nunca
- DROP 4 GIN indexes si `idx_scan = 0` confirmado en producción (PROMPT 12.6)
- Guardar solo `improved_text` si `status = 'applied'`; nullificar en draft archivados

JSONB simplificado:
- `findings`: max 5 items × max 200 chars = ~1KB máximo
- `suggestions`: max 5 items × max 200 chars = ~1KB máximo
- `checklist`: max 20 items booleanos — muy pequeño
- `metadata`: solo source_id + model — <100 bytes

---

### `usage_events`

**Problema actual:** Crece indefinidamente. Con 1.000 docentes = ~200.000 filas/mes = 2.4M filas/año. Sin TTL.

**Rediseño propuesto (Fase B):**

1. Crear tabla `monthly_usage_summaries`:
```sql
CREATE TABLE public.monthly_usage_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year_month text NOT NULL, -- '2026-05'
  event_type text NOT NULL,
  total_units integer NOT NULL DEFAULT 0,
  event_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, year_month, event_type)
);
```

2. Job mensual de agregación: sumar `usage_events` del mes anterior → `monthly_usage_summaries`
3. TTL para `usage_events`: eliminar registros > 90 días
4. Mantener `monthly_usage_summaries` indefinidamente (son pequeños — 12 filas/docente/año)

**Ahorro estimado:** 90% menos filas en `usage_events` a largo plazo.

---

### `system_events`

**Problema actual:** Log técnico sin TTL. Puede crecer 50-1.000 eventos/docente/mes.

**Rediseño propuesto (Fase B):**

TTL por severidad:
- `severity = 'info'` → eliminar después de 30 días
- `severity = 'warning'` → eliminar después de 90 días
- `severity = 'critical'` → mantener 365 días

Implementar como pg_cron (Pro) o endpoint admin cron (Free).

---

### `reinforcement_suggestions`

**Problema actual:** `evidence_json` copia datos de `gradebook_entries` y `evaluation_students`. `ai_narrative` sin límite. 3 GIN indexes nunca usados.

**Rediseño propuesto (Fase A):**

Inmediato (sin migración):
- Limitar `ai_narrative` a 1.500 chars en Server Action
- En `evidence_json`: guardar solo `{ student_id, evaluation_id, grade_numeric, triggered_rule }` — NO copiar textos completos

Migración posterior:
- DROP GIN indexes en `evidence_json`, `suggested_actions`, `metadata` si idx_scan=0
- Añadir `expires_at` para sugerencias con `status = 'archived'`

---

### `assessment_submissions`

**Problema actual:** `evidence_text` sin límite. Con 300 submissions/docente/mes × 1.000 docentes = 300K filas/mes.

**Rediseño propuesto (Fase A):**

Inmediato (sin migración):
- Limitar `evidence_text` a 3.000 chars en Server Action
- Limitar `teacher_feedback` a 1.000 chars en Server Action

A futuro (Fase C):
- Si el docente quiere adjuntar evidencia larga (trabajo del alumno, foto), usar Storage
- Guardar `evidence_storage_path` en lugar de texto completo

---

### `weekly_summaries`

**Problema actual:** `narrative_text` + `summary_text` sin límite. `source_snapshot` JSONB es snapshot completo — datos redundantes.

**Rediseño propuesto (Fase A/B):**

Inmediato (sin migración):
- Limitar `narrative_text` a 2.000 chars en Server Action
- `source_snapshot`: guardar solo conteos y IDs, no textos completos

Migración Fase B:
- Añadir `expires_at` para `status = 'archived'` > 12 meses → eliminar
- En `top_open_alerts`/`top_open_tasks`: guardar solo ID + título corto (<100 chars)

---

### `student_memories`

**Estado actual:** 1 fila por estudiante con `content_json JSONB`. Sin vectores. Diseño actual es bueno.

**Recomendación:** Mantener diseño actual. Limitar `content_json` a un resumen de max 2KB en el Server Action de generación. NO activar embeddings en esta tabla en plan gratuito.

---

### `messages`

**Estado actual:** `edited_text` (versión IA mejorada). Sin límite explícito.

**Rediseño propuesto (Fase A):** Limitar `edited_text` a 2.000 chars en Server Action. El mensaje original es típicamente corto (<500 chars).

---

## 11. Políticas de retención sugeridas

| Dato | Retención recomendada | Acción tras vencer |
|------|:---:|---|
| `quality_checks` status=draft | 60 días | Archivar → eliminar a los 60 días más |
| `quality_checks` status=reviewed | 180 días | Archivar |
| `quality_checks` status=applied | Indefinido | Solo preview + hash |
| `institutional_documents` status=draft | 30 días sin actividad | Archivar |
| `institutional_documents` status=approved | Indefinido | Mover a Storage |
| `institutional_documents` status=archived | 180 días | Eliminar de DB y Storage |
| `usage_events` detalle | 90 días | Agregar a monthly_usage_summaries |
| `monthly_usage_summaries` | Indefinido | Pequeñas — mantener |
| `system_events` severity=info | 30 días | Eliminar |
| `system_events` severity=warning | 90 días | Eliminar |
| `system_events` severity=critical | 365 días | Archivar |
| `alerts` status=resolved/dismissed | 60 días | Archivar archived_at |
| `teacher_tasks` status=done/dismissed | 60 días | Archivar archived_at |
| `weekly_summaries` status=archived | 12 meses | Eliminar |
| `reinforcement_suggestions` status=archived | 90 días | Eliminar |

---

## 12. Optimización de `usage_events` y `system_events`

### `usage_events` — solución sin pg_cron (compatible Free tier)

```typescript
// src/app/api/admin/cleanup/usage-events/route.ts
// Llamar desde GitHub Actions o Vercel cron mensualmente
// DELETE FROM usage_events WHERE created_at < now() - interval '90 days'
// INSERT INTO monthly_usage_summaries (...) SELECT ... FROM usage_events ...
```

### `system_events` — solución por severidad

```typescript
// Misma estrategia: endpoint admin protegido con requireAdmin()
// Ejecutar mensualmente
// DELETE FROM system_events WHERE created_at < now() - interval '30 days' AND severity = 'info'
// DELETE FROM system_events WHERE created_at < now() - interval '90 days' AND severity = 'warning'
```

---

## 13. Qué mantener completo (sin cambios)

| Tabla/Campo | Motivo |
|---|---|
| Todas las FKs y relaciones | Integridad referencial esencial |
| `gradebook_entries` (excepto `metadata` grande) | Registro legal de notas — NUNCA eliminar |
| `evaluations` | Estructura pedagógica permanente |
| `students`, `courses` | Core del sistema |
| `profiles`, `subscriptions` | Billing y auth |
| `quality_checks` status=applied | Evidencia de calidad aplicada |
| `institutional_documents` status=approved | Documentos oficiales firmados por docente |
| `alerts` activas | Seguimiento en tiempo real |
| LangGraph tables | Sistema externo — no tocar |

---

## 14. Qué resumir

| Campo | Cómo resumir |
|---|---|
| `reinforcement_suggestions.evidence_json` | Guardar solo `{ student_ids[], evaluation_id, grade_avg, rule_triggered }` |
| `weekly_summaries.source_snapshot` | Guardar solo `{ alert_ids[], task_ids[], evaluation_ids[] }` — no textos |
| `weekly_summaries.top_open_alerts` | Max 5 items: `{ id, title[<80chars] }` |
| `quality_checks.findings` | Max 5 hallazgos × 200 chars c/u |
| `quality_checks.suggestions` | Max 5 sugerencias × 200 chars c/u |
| `student_memories.content_json` | Un resumen compacto por estudiante — max 2KB total |

---

## 15. Qué mover a Storage

| Dato | Cuándo mover | Bucket sugerido |
|---|---|---|
| `institutional_documents.content_md` aprobado | Cuando status → 'approved' | `institutional-docs` (privado) |
| `institutional_documents.improved_content_md` aprobado | Cuando status → 'approved' | `institutional-docs` (privado) |
| Exportaciones DOCX/PDF | Al generarse | `exports` (privado, TTL 7 días) |
| Imágenes adjuntas (futuro) | Al subirse | `student-evidence` (privado) |
| Evidencia larga de submissions (futuro) | Si >5KB | `submissions-evidence` (privado) |

---

## 16. Qué eliminar tras X días

| Dato | TTL | Mecanismo |
|---|:---:|---|
| `quality_checks` draft | 60 días | Endpoint admin cron |
| `system_events` info | 30 días | Endpoint admin cron |
| `system_events` warning | 90 días | Endpoint admin cron |
| `usage_events` detalle | 90 días | Endpoint admin cron + agregación |
| Exportaciones en Storage | 7 días | Supabase Storage policy TTL |
| `institutional_documents` archived | 180 días | Endpoint admin cron |
| `reinforcement_suggestions` archived | 90 días | Endpoint admin cron |

---

## 17. Roadmap posterior de mejora

### Fase A — Inmediato, sin migración (antes de piloto con >10 docentes)

| Acción | Archivo | Riesgo |
|---|---|:---:|
| Limitar `evidence_text` a 3.000 chars | `src/app/actions/gradebook.ts` | 🟢 Bajo |
| Limitar `ai_narrative` a 1.500 chars | `src/app/actions/reinforcement.ts` | 🟢 Bajo |
| Limitar `narrative_text` a 2.000 chars | `src/app/actions/weekly-summary.ts` | 🟢 Bajo |
| Limitar `original_text` a 5.000 chars | `src/app/actions/quality-checks.ts` | 🟢 Bajo |
| Limitar `edited_text` a 2.000 chars | `src/app/actions/messages.ts` | 🟢 Bajo |
| Limitar `content_text` de resources a 2.000 chars | `src/app/actions/resources.ts` | 🟢 Bajo |
| Reducir `evidence_json` a refs por ID | `src/app/actions/reinforcement-engine.ts` | 🟡 Medio |
| Reducir `source_snapshot` a IDs | `src/app/actions/weekly-summary.ts` | 🟡 Medio |

### Fase B — Retención (antes de 100 docentes)

| Acción | Mecanismo | Riesgo |
|---|---|:---:|
| Crear `monthly_usage_summaries` + job de agregación | Migración SQL + endpoint admin | 🟡 Medio |
| TTL `system_events` por severity | Endpoint admin cron | 🟢 Bajo |
| Añadir `expires_at` a `quality_checks` | Migración SQL | 🟢 Bajo |
| Añadir `archived_at` a alerts y tasks | Migración SQL | 🟢 Bajo |
| Archivar `weekly_summaries` > 12 meses | Endpoint admin cron | 🟢 Bajo |

### Fase C — Storage privado (antes de 500 docentes)

| Acción | Mecanismo | Riesgo |
|---|---|:---:|
| Crear bucket `institutional-docs` en Supabase Storage | Dashboard Supabase | 🟢 Bajo |
| Mover `content_md` aprobado a Storage | Migración código + schema | 🟠 Alto |
| Añadir `content_preview` y `storage_path` a `institutional_documents` | Migración SQL | 🟡 Medio |
| Crear bucket `exports` con TTL 7 días | Dashboard Supabase | 🟢 Bajo |
| Generar DOCX directo a Storage | Refactor export route | 🟡 Medio |

### Fase D — Embeddings pagados (solo si hay caso de uso probado)

| Acción | Mecanismo | Riesgo |
|---|---|:---:|
| Activar pgvector en producción | Dashboard Supabase | 🟢 Bajo |
| Crear `teacher_memory_summaries` con campo vector | Migración SQL | 🟡 Medio |
| Embeddear solo resúmenes <500 chars de estudiantes | Server Action + pg_cron | 🟠 Alto |
| Restringir a plan pagado | Plan limit check | 🟢 Bajo |

### Fase E — Optimización post-piloto

| Acción | Cuándo |
|---|---|
| Revisar idx_scan de GIN indexes en producción | Después de 1 mes de piloto real |
| DROP GIN indexes con idx_scan = 0 | Confirmado con datos reales |
| Revisar crecimiento real por tabla | Cada 3 meses |
| Repetir auditoría completa con datos reales | Antes de 100 docentes |
| Evaluar particionamiento si usage_events >10M filas | Si se llega a 1.000 docentes |

---

## 18. Priorización económica

| Mejora | Ahorro potencial | Riesgo implementación | Impacto producto | Prioridad |
|---|:---:|:---:|:---:|:---:|
| Límites caracteres en Server Actions IA | Alto a escala | 🟢 Bajo | Ninguno — invisible al usuario | **P0** |
| TTL `usage_events` + `monthly_usage_summaries` | Alto | 🟡 Medio | Ninguno en funcionalidad | **P0** |
| TTL `system_events` | Medio | 🟢 Bajo | Ninguno | **P0** |
| Reducir `evidence_json` a refs | Medio | 🟡 Medio | Ninguno visible | **P1** |
| TTL `quality_checks` draft | Alto | 🟢 Bajo | Ninguno | **P1** |
| Archivar alerts/tasks resueltos | Medio | 🟢 Bajo | Ninguno | **P1** |
| Archivar weekly_summaries > 12 meses | Bajo-Medio | 🟢 Bajo | Ninguno | **P1** |
| DROP GIN indexes sin uso | Medio (escritura) | 🟡 Medio | Requiere monitoreo | **P2** |
| Storage para institutional_documents | Muy Alto | 🟠 Alto | Refactor significativo | **P2** |
| `monthly_usage_summaries` agregadas | Alto | 🟡 Medio | Sin impacto UI | **P2** |
| Bucket `exports` con TTL | Bajo-Medio | 🟢 Bajo | Mejora limpieza | **P2** |
| Añadir `expires_at` a quality_checks | Medio | 🟢 Bajo | Transparente | **P2** |
| Migrar content_md aprobado a Storage | Muy Alto | 🟠 Alto | Latencia levemente mayor | **P3** |
| Embeddings solo para pagados | Variable | 🟡 Medio | Feature premium | **P3** |
| Particionamiento usage_events | Alto (>10M filas) | 🔴 Alto | Solo si necesario | **P4** |

**P0** = implementar antes de piloto masivo · **P1** = después de piloto inicial · **P2** = antes de 100 docentes · **P3** = antes de 500 docentes · **P4** = solo si hay crecimiento real

---

## 19. Prompts posteriores recomendados

| Prompt | Objetivo | Cuándo ejecutarlo | Riesgo |
|---|---|---|:---:|
| **PROMPT 12.6** — Límites de caracteres en Server Actions IA | Añadir `.slice(0, N)` o validación en los 6 Server Actions con campos pesados | Antes de piloto | 🟢 Bajo |
| **PROMPT 12.7** — TTL `quality_checks` y `system_events` | Añadir `expires_at` a quality_checks, crear endpoint admin de cleanup por severity | Antes de 100 docentes | 🟢 Bajo |
| **PROMPT 12.8** — `monthly_usage_summaries` + job de agregación | Crear tabla, migración, endpoint admin cron para agregar usage_events | Antes de 100 docentes | 🟡 Medio |
| **PROMPT 12.9** — Archivar alerts/tasks/summaries resueltos | Añadir `archived_at`, job de archivado para registros resueltos >60 días | Antes de 100 docentes | 🟢 Bajo |
| **PROMPT 12.10** — Storage privado para documentos escolares | Crear bucket, refactor `institutional_documents` para mover approved a Storage | Antes de 500 docentes | 🟠 Alto |
| **PROMPT 12.11** — Auditoría post-piloto de índices reales | Re-ejecutar PROMPT 12.3 con datos reales, DROP GIN con idx_scan=0 confirmado | Después de 1 mes de piloto | 🟡 Medio |
| **PROMPT 12.12** — Estrategia de embeddings y memoria avanzada | Diseñar teacher_memory_summaries con vector, solo planes pagados | Solo si hay caso de uso probado | 🟠 Alto |

---

## 20. Veredicto

**Estado del diseño actual:** Correcto para pre-piloto y piloto hasta ~50 docentes sin cambios.

**Próxima acción obligatoria:** PROMPT 12.6 — añadir límites de caracteres en Server Actions IA. Sin riesgo, sin migración, máximo impacto preventivo a escala.

**Sin hacer eso:** A 500 docentes, `quality_checks` e `institutional_documents` pueden generar problemas reales de costo y rendimiento por el crecimiento sin límite de TEXT fields.

**Con optimizaciones P0+P1:** El diseño actual soporta cómodamente hasta 300 docentes con Free → Pro tier. Las fases B y C se implementan cuando hay datos reales que justifiquen el esfuerzo.

---

*Generado por PROMPT 12.5 — 2026-05-09*
