# DB_SCHEMA — Contrato de base de datos (v1)
Este documento define el “contrato” de base de datos del proyecto.
Su objetivo es evitar que se rompan tablas/campos a medida que Cursor avanza por fases.

## Principios (reglas duras)
1) Todo dato de usuario debe estar aislado por `user_id` y RLS.
2) No renombrar columnas durante el MVP.
3) Si se requiere un cambio:
   - Agregar columna nueva
   - Backfill
   - Mantener la anterior (deprecada) hasta fase de limpieza futura
4) Toda modificación se hace con migraciones nuevas (NO editar migraciones aplicadas).
5) FK estrictas para mantener integridad.
6) Evitar almacenar datos sensibles innecesarios (minimización). No pedir RUT.

---

## Convenciones generales
- Tipo PK: `uuid` con `gen_random_uuid()`
- Fechas: `timestamptz default now()`
- Campos multi-uso: `jsonb` cuando sea estrictamente necesario (rubrics, outputs IA)
- Todas las tablas “del usuario” incluyen:
  - `user_id uuid not null references auth.users(id) on delete cascade`
- Naming:
  - tablas en plural: `courses`, `students`, `documents`
  - columnas snake_case

---

## Extensiones requeridas
- `pgcrypto` (para gen_random_uuid si no viene por defecto)
- `vector` (pgvector) para embeddings (Fase 4)
Estas extensiones pueden habilitarse en migraciones.

---

# TABLAS DEL MVP (por fases)

## Fase 2/3: base SaaS + billing + uso

### 1) profiles
Propósito: perfil del profesor y plan.

Columnas:
- `user_id uuid primary key references auth.users(id) on delete cascade`
- `display_name text`
- `locale text not null default 'es-CL'`
- `plan text not null default 'free'`  -- enum lógico: free|pro|premium
- `created_at timestamptz not null default now()`

Índices:
- PK ya cubre user_id.

Notas:
- Se crea automáticamente con trigger en auth.users.

---

### 2) subscriptions
Propósito: reflejar estado de Stripe y periodo actual.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade unique`
- `stripe_customer_id text`
- `stripe_subscription_id text`
- `status text` -- active|trialing|canceled|past_due|incomplete|incomplete_expired|unpaid
- `current_period_end timestamptz`
- `created_at timestamptz not null default now()`

Índices:
- unique(user_id)
- index(stripe_customer_id)
- index(stripe_subscription_id)

Notas:
- Actualizada por webhook (service role).

---

### 3) usage_events
Propósito: controlar consumo mensual por plan y telemetría mínima.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `event_type text not null`
  Ejemplos:
  - `generate_style`
  - `generate_report`
  - `generate_grading`
  - `generate_message`
  - `demo_seed`
- `units int not null default 1` (cada generación = 1 unidad en MVP)
- `meta jsonb` (opcional) -- info no sensible: model, tokens_est, feature, etc.
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- index(user_id, event_type, created_at desc)

Notas:
- En el futuro, units puede representar tokens o costo, pero en MVP mantener simple.

---

## Fase 3: base académica

### 4) courses
Propósito: cursos del profesor.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `name text not null` (ej: “Lenguaje 5°B”)
- `level text` (ej: “5° Básico”, “2° Medio”) -- opcional
- `school_name text` -- opcional (para futuro B2B)
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- index(user_id, name)

---

### 5) students
Propósito: alumnos del profesor (minimización de datos).

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `course_id uuid not null references courses(id) on delete cascade`
- `first_name text not null`
- `last_name text not null`
- `notes text` -- observaciones generales (opcional)
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, course_id)
- index(user_id, last_name)
- index(course_id, last_name)

Regla importante:
- Un `student.course_id` debe pertenecer al MISMO `user_id` (se refuerza en RLS C2).

---

## Fase 4/5/6/7: IA + documentos + evaluación + comunicaciones

### 6) style_profiles
Propósito: guardar el “perfil de estilo” del profesor (resultado IA).

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `status text not null default 'active'` -- active|archived
- `style_summary jsonb not null` -- salida acorde a PROMPTS_SCHEMA (style_profile)
- `embedding vector(1536)` -- dimensión a definir según modelo embedding (ajustable)
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- (opcional) ivfflat en embedding (cuando haya volumen)

Notas:
- Solo 1 activo por usuario (se puede controlar con constraint parcial en C2).

---

### 7) style_samples
Propósito: muestras de texto que el profesor sube para aprender estilo.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `style_profile_id uuid not null references style_profiles(id) on delete cascade`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `source text` -- 'upload'|'paste'|'demo'
- `text_excerpt text not null` -- extracto (no necesariamente texto completo)
- `embedding vector(1536)`
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- index(style_profile_id)

Notas:
- Minimización: guardar extractos, no documentos enteros.

---

### 8) documents
Propósito: historial de informes generados y su export.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `course_id uuid not null references courses(id) on delete cascade`
- `student_id uuid references students(id) on delete cascade` (opcional)
- `doc_type text not null`
- `prompt_version text not null`
- `output_text text`
- `export_url text`
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- index(student_id)

---

### 9) rubrics
Propósito: rúbricas creadas por los profesores para evaluar.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `name text not null`
- `criteria_json jsonb not null`
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)

---

### 10) assessments
Propósito: evaluaciones realizadas con sugerencias de IA e intervenciones del profesor.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `course_id uuid not null references courses(id) on delete cascade`
- `student_id uuid references students(id) on delete cascade` (opcional)
- `rubric_id uuid references rubrics(id)`
- `title text not null`
- `input_text text`
- `ai_suggestion_json jsonb`
- `final_grade text`
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, course_id)
- index(student_id)

---

### 11) messages
Propósito: registro de mensajes enviados a apoderados.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `course_id uuid not null references courses(id) on delete cascade`
- `student_id uuid references students(id) on delete cascade` (opcional)
- `message_type text not null`
- `tone text not null`
- `output_text text`
- `created_at timestamptz not null default now()`

Índices:
- index(user_id, created_at desc)
- index(student_id)

---

## Fase 8+: Expansiones (Memoria Pedagógica)

### 12) student_memories
Propósito: resumen evolutivo del alumno generado a partir de su historial.

Columnas:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `student_id uuid not null references students(id) on delete cascade unique`
- `content_json jsonb not null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Índices:
- unique(student_id)
- index(user_id)

Notas:
- Solo hay 1 memoria activa por alumno, que se va actualizando o sobreescribiendo.
