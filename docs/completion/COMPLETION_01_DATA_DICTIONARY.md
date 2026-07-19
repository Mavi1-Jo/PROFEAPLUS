# COMPLETION 01: Diccionario de Datos de Persistencia

## Entidad: `teacher_rubrics`
Propósito: Almacena las rúbricas canónicas creadas por los docentes.
- `id` (uuid, no nulo, default `gen_random_uuid()`, PK): Identificador único.
- `user_id` (uuid, no nulo, FK a `auth.users`): Docente propietario. RLS enforcing.
- `course_id` (uuid, nullable, FK a `courses`): Curso opcional donde se creó.
- `title` (text, no nulo): Título de la rúbrica.
- `description` (text, nullable): Descripción.
- `criteria_json` (jsonb, no nulo, default `[]`): Criterios de evaluación.
- `total_score` (numeric, nullable): Puntaje máximo total.
- `status` (text, no nulo, default `'active'`): Estado (`draft`, `active`, `archived`).
- `created_at` (timestamptz, no nulo, default `now()`)
- `updated_at` (timestamptz, no nulo, default `now()`)
- `archived_at` (timestamptz, nullable): Fecha de archivado.

## Entidad: `pedagogical_reports`
Propósito: Informes pedagógicos generados, con soporte para borrador y aprobación.
- `id` (uuid, no nulo, default `gen_random_uuid()`, PK)
- `user_id` (uuid, no nulo, FK a `auth.users`): Creador del informe.
- `course_id` (uuid, no nulo, FK a `courses`): Curso asociado.
- `student_id` (uuid, nullable, FK a `students`): Estudiante asociado.
- `report_type` (text, no nulo): Tipo de informe (ej. cualitativo, avance).
- `title` (text, no nulo)
- `period` (text, nullable)
- `source_summary` (text, nullable)
- `draft_content` (text, nullable): Borrador inicial propuesto por IA.
- `teacher_edited_content` (text, nullable): Versión final editada y aprobada por el docente.
- `status` (text, no nulo, default `'draft'`): `draft`, `approved`, `archived`.
- `created_at`, `updated_at` (timestamptz)
- `approved_at`, `archived_at` (timestamptz)

## Entidad: `grading_records`
Propósito: Registro completo de corrección (borrador IA y aprobación docente) para una evaluación.
- `id` (uuid, PK)
- `user_id` (uuid, FK `auth.users`): Docente revisor.
- `course_id` (uuid, FK `courses`)
- `student_id` (uuid, FK `students`)
- `evaluation_id` (uuid, FK `evaluations`)
- `submission_id` (uuid, nullable, FK `assessment_submissions`)
- `rubric_id` (uuid, nullable, FK `teacher_rubrics`)
- `input_type` (text, no nulo)
- `teacher_instructions` (text, nullable)
- `ai_draft_feedback` (text, nullable): Sugerencia inicial IA.
- `teacher_edited_feedback` (text, nullable): Feedback final docente.
- `suggested_score` (numeric, nullable, constraint `>=0`)
- `approved_score` (numeric, nullable, constraint `>=0`)
- `status` (text, no nulo, default `'draft'`): `draft`, `reviewed`, `approved`, `archived`.
- `created_at`, `updated_at`, `approved_at`, `archived_at` (timestamptz)

## Entidad: `student_memories`
Propósito: Historial clínico resumido de la trayectoria de un estudiante.
- `id` (uuid, PK)
- `user_id` (uuid, FK `auth.users`)
- `student_id` (uuid, FK `students`, *UNIQUE CONSTRAINT ELIMINADA*)
- `content_json` (jsonb, no nulo): Memoria aprobada.
- `draft_content_json` (jsonb, nullable): Borrador en edición.
- `status` (text, no nulo, default `'approved'`): `draft`, `approved`, `superseded`, `archived`.
- `created_at`, `updated_at`, `approved_at`, `superseded_at` (timestamptz)
- `source_references` (jsonb, nullable)
