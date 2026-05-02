# PROFEA — Workflows de Interconexión

## Visión

PROFEA evoluciona desde una colección de herramientas hacia un **sistema operativo docente conectado**.

Hoy el docente usa módulos aislados: evalúa por un lado, comunica por otro, genera informes por separado. La visión es que cada acción alimente al sistema completo: una evaluación no rendida genera una alerta, la alerta sugiere una tarea, la tarea puede derivar en una comunicación al apoderado, todo eso aparece en el resumen semanal, y el docente solo toma decisiones — no administra datos.

---

## Mapa de entidades conectadas

```
profiles
  └─► courses
        └─► students
              ├─► evaluations (Fase B)
              │     └─► evaluation_students (Fase B) — roster con estado por alumno
              ├─► assessment_submissions (Fase C) — entregas individuales con nota
              ├─► gradebook_entries (Fase C) — nota final registrada
              ├─► alerts (Fase D) — alertas automáticas determinísticas
              ├─► teacher_tasks (Fase E) — tareas creadas desde alertas
              ├─► messages (existente) — comunicaciones al apoderado
              ├─► student_memories (existente) — memoria acumulativa del alumno
              ├─► documents (existente) — informes generados
              └─► assessments (existente) — evaluaciones individuales con IA
rubrics (existente) — rúbricas reutilizables
style_profiles (existente) — estilo docente
usage_events (existente) — tracking de consumo por plan
```

---

## Caso de uso central: "Anita no rindió"

Este caso ilustra el sistema conectado de punta a punta.

### Paso a paso

1. **Curso 4°B existe** en `courses`.
2. **Evaluación "Prueba 2 Matemática"** se crea en `evaluations` asociada al curso.
3. **Anita está en el roster** — `evaluation_students` tiene una fila con `status = 'expected'`.
4. **El día de la prueba pasa** — el docente no marca a Anita como presente.
5. **El sistema detecta** (SQL determinístico): `evaluation_students.status = 'expected'` y la fecha ya pasó → estado actualizado a `'missing'`.
6. **Se crea una alerta** (SQL + regla): `alerts` inserta fila de tipo `missing_submission` para Anita en esa evaluación.
7. **Se crea una tarea docente** (SQL + regla): `teacher_tasks` inserta `"Contactar apoderado de Anita — ausente en Prueba 2 Matemática"`.
8. **El docente ve la sugerencia de comunicación** — desde la tarea, puede lanzar el wizard de comunicaciones que llama IA para redactar el mensaje al apoderado.
9. **Aparece en el resumen semanal** — la alerta y la tarea se incluyen en el resumen IA del lunes.
10. **Se resuelve** — cuando el docente registra la evaluación de Anita (nota o justificación), la alerta se cierra y la tarea se marca completada.

### Responsabilidades por capa

| Paso | Qué lo hace | Cómo |
|------|-------------|------|
| Detectar ausencia | SQL determinístico | Query sobre `evaluation_students` |
| Marcar missing | TypeScript + Supabase | Update de status |
| Crear alerta | TypeScript + regla | Insert en `alerts` |
| Crear tarea | TypeScript + regla | Insert en `teacher_tasks` |
| Redactar comunicación | IA bajo demanda | Wizard con aprobación docente |
| Resumen semanal | IA bajo demanda | Trigger manual o cron |
| Resolución | SQL determinístico | Update al registrar nota |

---

## Eventos que generarán alertas (Fase D)

| Evento | Fuente determinística | Tipo de alerta |
|--------|----------------------|----------------|
| Alumno ausente en evaluación | `evaluation_students.status = missing` | `missing_submission` |
| Evaluación sin corregir > N días | `assessment_submissions.status = pending` | `pending_grading` |
| Nota faltante en gradebook | `gradebook_entries` vacío post-fecha | `missing_grade` |
| Feedback sin aprobación docente | `assessments.ai_suggestion_json` no confirmado | `pending_approval` |
| Documento vencido | `documents.created_at` + regla de expiración | `document_overdue` |

---

## Qué existe hoy (post Fase G)

Fase G implementa el resumen semanal conectado, determinístico en datos y con narrativa IA bajo demanda:

- **`weekly_summaries`** — tabla con UNIQUE(user_id, week_start, week_end). Almacena conteos determinísticos de alertas, tareas, evaluaciones y mensajes de la semana. Estados: `draft`, `reviewed`, `archived`.
- **`generateWeeklySummary(weekStart?, weekEnd?)`** — recopila datos de la semana actual (o semana indicada) desde `alerts`, `teacher_tasks`, `evaluations` y `messages`. Hace upsert idempotente. Sin IA.
- **`generateWeeklySummaryNarrative(summaryId)`** — narrativa IA bajo demanda (solo cuando el docente pulsa el botón). Usa gemini-2.5-flash, tono del estilo docente, máximo 300 palabras. Guarda en `narrative_text`. Gasta 1 crédito de plan.
- **`getWeeklySummaries()`** — lista los últimos 12 resúmenes del docente.
- **`updateWeeklySummaryStatus(summaryId, status)`** — gestiona estados `draft → reviewed → archived`.
- **UI `/app/resumen-semanal`** — semana actual expandida por defecto, semanas anteriores colapsadas. Stats grid (alertas, tareas, evaluaciones, comunicaciones). Botón "Generar narrativa con IA" visible solo si no hay narrativa. Acciones de estado (Marcar revisado / Archivar).
- **Navegación** — ítem "Resumen" con ícono `BarChart3` agregado al sidebar desktop, entre Pendientes y Comunicaciones.
- **Guardrails** — narrativa solo bajo demanda explícita. Datos determinísticos siempre disponibles sin IA. El docente puede archivar o marcar revisado, pero no comparte automáticamente.
- **Fase H pendiente** — Banco de preguntas + recursos, no implementado todavía.

---

## Qué existe hoy (post Fase F)

Fase F implementa comunicaciones al apoderado desde alertas y tareas docentes, bajo demanda:

- **Columnas nuevas en `messages`** — `alert_id`, `teacher_task_id`, `source_type` (`manual`/`alert`/`task`), `draft_status` (`draft`/`edited`/`approved`/`copied`/`discarded`), `edited_text`, `approved_at`, `updated_at`.
- **`generateMessageFromTask(taskId)`** — IA bajo demanda (solo cuando el docente presiona el botón). Busca tarea con joins a course/student/evaluation/alert, construye contexto pedagógico, llama a gemini-2.5-flash con reglas estrictas de tono empático, guarda en `messages` con `source_type='task'` y `draft_status='draft'`. Dedupe: si ya existe borrador no descartado para esa tarea, lo retorna en vez de crear otro.
- **`generateMessageFromAlert(alertId)`** — Igual pero desde alerta. Solo si la alerta tiene `student_id`.
- **`updateMessageDraftStatus`** — Gestiona estados del borrador con `approved_at` y `edited_text`.
- **`getMessagesFromTasksOrAlerts`** — Lista mensajes conectados a tareas o alertas.
- **Guardrails** — No se ofrece botón si la alerta/tarea no tiene `student_id`. No se envía nada automáticamente. No se cambia estado de alerta ni tarea al generar mensaje.
- **UI `/app/pendientes`** — Tareas con `student_id` activas muestran botón "Redactar comunicación".
- **UI `/app/alertas`** — Alertas con alumno específico muestran botón "Redactar comunicación".
- **UI `/app/comunicaciones`** — Historial muestra badges de origen (Manual/Alerta/Pendiente) y estado de borrador (Borrador/Editado/Aprobado/Copiado/Descartado). Muestra `edited_text` si existe, si no `output_text`.
- **Prompts documentados** — `prompts/v1/message-from-task.md` y `prompts/v1/message-from-alert.md`. Implementación inline en `messages.ts` (consistente con el módulo existente).
- **Fase G pendiente** — Resumen semanal conectado, no implementado todavía.

---

## Qué existe hoy (post Fase E)

Fase E implementa el motor de tareas docentes generadas desde alertas:

- **`teacher_tasks`** — tareas accionables para el docente. Vinculadas a `alerts` mediante FK `alert_id`. Deduplicadas con `UNIQUE(user_id, dedupe_key)` (`task:{alert_id}:{task_type}`). Estados: `open`, `in_progress`, `done`, `dismissed`.
- **Motor `runTaskEngineFromAlerts`** — lee alertas `open`/`in_progress` y crea tareas según la regla: `student_absent → review_absence`, `missing_submission → contact_guardian`, `pending_grade → grade_submission`, `pending_review → review_pending_feedback`, `evaluation_incomplete → close_evaluation`. Sin IA.
- **Tareas manuales** — `createManualTask` permite crear tareas sin alerta asociada (`task_type = 'manual'`).
- **`updateTeacherTaskStatus`** — gestión de estados con `completed_at`/`dismissed_at` automáticos.
- **UI** — página `/app/pendientes` con resumen (abiertas/en progreso/urgentes/alta prioridad), lista ordenada por prioridad, y acciones por tarea.
- **Navegación** — ítem "Pendientes" agregado al sidebar desktop, entre Alertas y Comunicaciones.
- **Integración** — botón "Generar pendientes" disponible desde `/app/alertas` y desde `/app/evaluaciones/[id]`.
- **Flujo recomendado** — primero "Detectar alertas" (Fase D), luego "Generar pendientes" (Fase E), ambos manuales sin cron.
- **Sin IA** — 100% SQL + TypeScript + Server Actions determinísticos.
- **Fase F pendiente** — las tareas pueden derivar en comunicaciones al apoderado, pero eso se implementa en Fase F.

---

## Qué existe hoy (post Fase D)

Fase D implementa el motor de alertas determinístico:

- **`system_events`** — registro de hechos determinísticos del sistema (auditoría). Cada ejecución del motor crea un evento por condición detectada.
- **`alerts`** — alertas accionables para el docente. Persistidas, no duplicadas gracias a `dedupe_key` único `(user_id, dedupe_key)`.
- **Motor `runAlertEngineForEvaluation`** — 5 reglas determinísticas: `student_absent`, `missing_submission`, `pending_grade`, `pending_review`, `evaluation_incomplete`. Sin IA.
- **Resolución automática** — si una condición deja de existir en la siguiente ejecución, la alerta pasa a `resolved` automáticamente. El historial no se borra.
- **`dedupe_key`** — clave estable por tipo y entidad (ej. `student_absent:{evaluation_student_id}`). Garantiza idempotencia.
- **UI** — botón "Detectar alertas" en `/app/evaluaciones/[id]`, página `/app/alertas` con listado, resumen, resolución manual y descarte.
- **Navegación** — ítem "Alertas" agregado al sidebar desktop.
- **Sin IA** — 100% SQL + TypeScript + Server Actions determinísticos.

---

## Qué existe hoy (post Fase C)

Fase C implementa submissions y gradebook determinísticos:

- **`assessment_submissions`** — entrega individual por alumno: estado, evidencia, nota numérica/texto, feedback docente. Vinculada a `evaluation_students` mediante FK única.
- **`gradebook_entries`** — entrada de libro de notas por alumno: nota, peso, estado (`draft`/`pending_review`/`published`/`exempted`/`absent`), fuente. Vinculada a `assessment_submissions`.
- **Sincronización desde roster** — `syncEvaluationSubmissions` crea las filas faltantes sin duplicar.
- **Sincronización de estados** — `updateSubmission` mantiene `evaluation_students.submission_status` alineado; `upsertGradebookEntry` mantiene `evaluation_students.grading_status` alineado de forma determinística.
- **UI** — sección "Submissions y Libro de Notas" integrada en `/app/evaluaciones/[id]` con edición en línea por alumno.
- **Regla explícita** — ausencia NO implica nota cero automática; el docente decide el estado manualmente.

---

## Qué existe hoy (post Fase B)

Fase B implementa evaluaciones grupales con roster determinístico:

- **`evaluations`** — entidad grupal asociada a un curso; estados: `draft`, `scheduled`, `in_progress`, `grading`, `incomplete`, `closed`, `archived`.
- **`evaluation_students`** — roster por alumno con estados de asistencia, entrega y corrección; generado automáticamente al crear la evaluación.
- **Roster determinístico** — sin IA; 100% SQL + TypeScript; `syncEvaluationRoster` agrega alumnos nuevos sin duplicar existentes.
- **UI**: `/app/evaluaciones` (lista + creación) y `/app/evaluaciones/[id]` (detalle + cambio de estado por alumno).

---

## Qué ya existe hoy (post Fase A)

| Módulo | Tabla(s) | Action(s) | UI |
|--------|----------|-----------|-----|
| Cursos | `courses` | `courses.ts` | `/app/cursos` |
| Alumnos | `students` | `students.ts`, `api/students` | `/app/cursos/[id]`, `/app/cursos/[id]/alumno/[studentId]` |
| Evaluación IA | `assessments`, `rubrics` | `assessments.ts`, `grading.ts`, `rubrics.ts` | `/app/evaluar` |
| Informes | `documents` | `report.ts`, `documents.ts` | `/app/informes` |
| Comunicaciones | `messages` | `messages.ts` | `/app/comunicaciones` |
| Estilo docente | `style_profiles`, `style_samples` | `style.ts` | `/app/estilo` |
| Memoria alumno | `student_memories` | `memory.ts` | dentro de `/app/cursos/[id]/alumno/[studentId]` |
| Billing | `profiles.plan`, `subscriptions` | `api/payments/*` | `/app/billing` |
| Uso/límites | `usage_events` | `lib/usage.ts` | (interno) |
| Auth | `profiles` | `auth.ts` | `/login`, `/signup` |

---

## Qué se añadirá por fase

| Fase | Qué se añade | Tablas nuevas | Usa IA |
|------|-------------|---------------|--------|
| B | Evaluaciones grupales + roster | `evaluations`, `evaluation_students` | No |
| C | Submissions + gradebook | `assessment_submissions`, `gradebook_entries` | No |
| D | Motor de alertas | `alerts`, `system_events` | No |
| E | Tareas automáticas docentes | `teacher_tasks` | No |
| F | Comunicaciones desde alertas | (reutiliza `messages`) | Sí, bajo demanda |
| G | Resumen semanal conectado | (reutiliza tablas existentes) | Sí, bajo demanda |
| H | Banco de preguntas + recursos | `question_bank_items`, `resources` | Sí, bajo demanda |
| I | Reforzamiento automático | `reinforcement_suggestions` | Sí, bajo demanda |
| J | Quality checker pedagógico | (reutiliza tablas existentes) | Sí, bajo gatillo |
| K | Documentos institucionales conectados | (reutiliza `documents`) | Sí, bajo demanda |

---

## Partes que requieren aprobación docente

- Feedback de evaluación generado por IA → debe confirmarse antes de guardarse.
- Comunicación al apoderado redactada por IA → el docente la revisa y envía.
- Resumen semanal → generado, pero el docente decide si compartirlo.
- Reforzamiento sugerido → propuesta, el docente aprueba o descarta.
- Documentos institucionales → generados con aprobación explícita en cada paso.

El sistema **nunca actúa externamente de forma autónoma**. La IA propone; el docente decide.