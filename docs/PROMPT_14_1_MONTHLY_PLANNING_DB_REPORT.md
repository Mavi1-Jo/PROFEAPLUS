# PROMPT 14.1 — Monthly Planning DB Report

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Crear la base de datos local para el módulo **Planificación mensual** de Profe A+. Incluye:
- 4 tablas nuevas con RLS owner-only
- Índices de rendimiento
- 7 nuevas entradas en `ai_operation_catalog`
- Constantes de límites de texto en `data-limits.ts`

Sin ejecutar migración remota. Sin tocar producción.

---

## 2. Migración creada

**Archivo:** `supabase/migrations/20260523000000_monthly_planning.sql`

- Ejecutada localmente: **NO** (local-only, pendiente para staging)
- Ejecutada remotamente: **NO**
- Nombre de archivo: siguiente timestamp disponible (el mayor existente era `20260518001000`)

---

## 3. Tablas creadas

### 3.1 `monthly_plans`
Planificación mensual del docente. Contiene datos del formulario inicial.

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | uuid PK | Identificador |
| `user_id` | uuid FK → auth.users | Dueño (RLS) |
| `course_id` | uuid FK → courses (nullable) | Curso asociado |
| `subject` | text NOT NULL | Asignatura |
| `level` | text | Nivel/grado |
| `country` | text default 'CL' | País |
| `month_year` | text CHECK `^[0-9]{4}-[0-9]{2}$` | Mes objetivo (ej: 2026-06) |
| `weeks_count` | smallint 1–5 | Semanas del mes |
| `hours_per_week` | smallint 1–20 (nullable) | Horas/clases por semana |
| `general_objective` | text | Objetivo general |
| `teaching_style` | text | Estilo de trabajo |
| `inclusive_focus` | boolean | Enfoque inclusivo |
| `credit_mode` | text CHECK ahorro/standard/completo | Modo IA seleccionado |
| `status` | text CHECK draft/map_proposed/in_progress/completed/archived | Estado |
| `expires_at` | timestamptz | Retención automática |
| `created_at` / `updated_at` | timestamptz | Timestamps |

### 3.2 `monthly_plan_documents`
Documento curricular pegado/subido por el docente.

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | uuid PK | Identificador |
| `plan_id` | uuid FK → monthly_plans CASCADE | Plan asociado |
| `user_id` | uuid FK → auth.users | Dueño (RLS) |
| `document_name` | text NOT NULL | Nombre descriptivo |
| `document_type` | text CHECK nullable | Tipo (oa_curriculum, temario, pauta_utp, planificacion, programa, otro) |
| `content_text` | text | Texto pegado por el docente |
| `file_url` | text | URL en Storage (fase futura) |
| `created_at` | timestamptz | Timestamp |

### 3.3 `monthly_plan_weeks`
Semanas del mes (1–5). Mapa propuesto por IA, editado y aprobado por docente.

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | uuid PK | Identificador |
| `plan_id` | uuid FK → monthly_plans CASCADE | Plan asociado |
| `user_id` | uuid FK → auth.users | Dueño (RLS) |
| `week_number` | smallint 1–5 | Número de semana |
| `week_label` | text | Etiqueta descriptiva |
| `status` | text CHECK | proposed / approved / generating / generated / in_use / completed / archived |
| `proposed_objectives` | text | Objetivos propuestos por IA |
| `proposed_content` | text | Contenidos propuestos |
| `proposed_activities` | text | Actividades propuestas |
| `teacher_notes` | text | Notas del docente |
| `approved_at` | timestamptz | Cuándo el docente aprobó |
| `generated_at` | timestamptz | Cuándo se generaron materiales |
| `expires_at` | timestamptz | Retención |
| Constraint | UNIQUE(plan_id, week_number) | Una semana por número por plan |

### 3.4 `monthly_plan_materials`
Materiales generados por la IA para cada semana.

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | uuid PK | Identificador |
| `week_id` | uuid FK → monthly_plan_weeks CASCADE | Semana asociada |
| `plan_id` | uuid FK → monthly_plans CASCADE | Plan (redundante para queries directas) |
| `user_id` | uuid FK → auth.users | Dueño (RLS) |
| `material_type` | text CHECK | week_plan / objectives / activities / printable_resource / presentation / guide / test / answer_key / rubric / reinforcement / teacher_checklist / parent_message / differentiated / visual_brief / other |
| `title` | text | Título del material |
| `content_text` | text | Contenido Markdown |
| `status` | text CHECK | draft / approved / archived |
| `adjustment_used` | boolean default false | Ajuste menor gratuito usado |
| `expires_at` | timestamptz | Retención |

---

## 4. RLS y policies

Patrón uniforme en las 4 tablas:

```sql
alter table public.[tabla] enable row level security;

create policy "Users can manage own [tabla]"
  on public.[tabla] for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

- No hay policies públicas
- No hay `using (true)` ni `with check (true)`
- Cada usuario ve únicamente sus propios registros
- Triggers `updated_at` usan `public.set_updated_at()` (existente desde migración 20260503)

---

## 5. Índices

| Índice | Tabla | Columnas | Propósito |
|--------|-------|---------|-----------|
| `idx_monthly_plans_user_created` | monthly_plans | (user_id, created_at DESC) | Lista de planificaciones del usuario |
| `idx_monthly_plans_user_month` | monthly_plans | (user_id, month_year) | Buscar por mes |
| `idx_monthly_plans_user_status` | monthly_plans | (user_id, status) | Filtrar por estado |
| `idx_monthly_plan_documents_plan` | monthly_plan_documents | (plan_id) | Documentos de un plan |
| `idx_monthly_plan_documents_user` | monthly_plan_documents | (user_id, created_at DESC) | Documentos del usuario |
| `idx_monthly_plan_weeks_plan_week` | monthly_plan_weeks | (plan_id, week_number) | Semanas de un plan |
| `idx_monthly_plan_weeks_user_status` | monthly_plan_weeks | (user_id, status) | Semanas pendientes/aprobadas |
| `idx_monthly_plan_materials_week_type` | monthly_plan_materials | (week_id, material_type) | Materiales de una semana |
| `idx_monthly_plan_materials_plan` | monthly_plan_materials | (plan_id) | Todos los materiales del mes |
| `idx_monthly_plan_materials_user_created` | monthly_plan_materials | (user_id, created_at DESC) | Historia del usuario |
| `idx_monthly_plan_materials_user_expires` | monthly_plan_materials | (user_id, expires_at) | Job de retención |

Total: **11 índices**

---

## 6. Operaciones IA agregadas al catálogo

| operation_type | Ahorro (cr) | Estándar (cr) | Completo (cr) | Modo imagen |
|---|---:|---:|---:|---|
| `monthly_planning_analyze_document` | 150 | 250 | 450 | No |
| `monthly_planning_generate_week_plan` | 450 | 900 | 1.600 | No |
| `monthly_planning_generate_week_materials` | 900 | 1.600 | 2.800 | No |
| `monthly_planning_generate_month_4w` | 3.200 | 5.800 | 10.500 | No |
| `monthly_planning_generate_month_5w` | 4.000 | 7.200 | 12.500 | No |
| `monthly_planning_image_pack_week` | N/D | 900 | 2.000 | Sí (sin ahorro) |
| `monthly_planning_image_pack_month` | N/D | 3.500 | 6.500 | Sí (sin ahorro) |

**Reglas cumplidas:**
- Todas tienen `active = true`
- Imágenes: `has_ahorro_mode = false`, `credits_ahorro_estimate = null`
- Resto: `has_ahorro_mode = true`, `has_completo_mode = true`
- `on conflict (operation_type) do update` — idempotente
- No se modificaron entradas existentes

**Relación validada con planes:**

| Plan | Créditos | Permite |
|------|---:|---|
| Free (100 trial) | 100 | No llega a analizar (150 mínimo) → CTA upgrade |
| Aula | 2.000 | Analizar (250) + 1 semana plan std (900) = 1.150 ✅ |
| Avanza | 6.000 | Mes ahorro 4w (3.200) + análisis (150) = 3.350 ✅ |
| Potencia | 15.000 | Mes completo 4w (10.500) + análisis (450) = 10.950 ✅ |

---

## 7. Límites de texto

Constantes añadidas al objeto `DATA_LIMITS` en `src/lib/data-limits.ts`:

| Constante | Valor | Uso |
|-----------|------:|-----|
| `monthlyPlanningDocumentText` | 8.000 | Texto del documento curricular pegado |
| `monthlyPlanningGeneralObjective` | 1.500 | Objetivo general del plan |
| `monthlyPlanningWeekField` | 2.000 | Cada campo de semana (objetivos, contenidos, actividades) |
| `monthlyPlanningTeacherNotes` | 2.000 | Notas del docente por semana |
| `monthlyPlanningMaterialText` | 10.000 | Contenido de cada material generado |

Sin romper imports ni constantes existentes.

---

## 8. Validaciones

| Comando | Resultado |
|---------|---------|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Compiled successfully |

---

## 9. Seguridad

- Production tocada: **NO**
- Supabase remoto tocado: **NO**
- Vercel Production tocado: **NO**
- Migraciones remotas ejecutadas: **NO**
- Secrets expuestos: **NO**
- Push realizado: **NO**

---

## 10. Próximo paso recomendado

**PROMPT 14.2** — Server actions base: crear `src/app/actions/monthly-planning.ts` con funciones CRUD para `monthly_plans`, `monthly_plan_documents` y `monthly_plan_weeks`. Tipos TypeScript exportados. Sin UI todavía. Lint + tsc + build + commit local.

---

## 11. Ajuste 14.1A — Endurecimiento de migración

**Fecha:** 2026-05-23  
**Commit:** pendiente

### Cambios aplicados

| # | Cambio | Detalle |
|---|--------|---------|
| A | Policies idempotentes | `drop policy if exists` añadido antes de `create policy` en las 4 tablas |
| B | `month_year` más estricto | Regex cambiado a `'^[0-9]{4}-(0[1-9]|1[0-2])$'` — rechaza meses `00` y `13+` |
| C | `monthly_plan_documents.updated_at` | Columna añadida + trigger `set_monthly_plan_documents_updated_at` |

### Resultado de policies tras el ajuste

```sql
drop policy if exists "Users can manage own monthly plans" on public.monthly_plans;
create policy "Users can manage own monthly plans" ...

drop policy if exists "Users can manage own monthly plan documents" on public.monthly_plan_documents;
create policy "Users can manage own monthly plan documents" ...

drop policy if exists "Users can manage own monthly plan weeks" on public.monthly_plan_weeks;
create policy "Users can manage own monthly plan weeks" ...

drop policy if exists "Users can manage own monthly plan materials" on public.monthly_plan_materials;
create policy "Users can manage own monthly plan materials" ...
```

### No ejecutado

- Migración NO aplicada remotamente.
- No se tocó Supabase remoto ni Production.

### Validaciones post-ajuste

| Comando | Resultado |
|---------|---------|
| `npm run lint` | ✅ 0 errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Compiled successfully |
