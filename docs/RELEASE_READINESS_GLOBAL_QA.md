# PROFEA — Release Readiness Global QA
## Fase A–G — Piloto Real

**Fecha de auditoría:** 2026-05-02  
**Ejecutado por:** Lead QA Engineer + Release Manager (Claude Sonnet 4.6)  
**Proyecto:** PROFEAPLUS — East US (North Virginia)  
**Supabase CLI:** 2.84.4  
**Next.js:** 16.1.6  

---

## Alcance revisado

| Fase | Descripción | Estado |
|------|-------------|--------|
| A | Cursos, alumnos, evaluación IA, informes, comunicaciones, estilo, auth | ✅ OK |
| B | Evaluaciones grupales + roster determinístico | ✅ OK |
| C | Submissions + gradebook | ✅ OK |
| D | Motor de alertas determinístico | ✅ OK |
| E | Tareas automáticas docentes | ✅ OK |
| F | Comunicaciones desde alertas y tareas (IA bajo demanda) | ✅ OK |
| G | Resumen semanal conectado (determinístico + IA opcional) | ✅ OK |

---

## 1. Tablas remotas confirmadas (21/21)

```
alerts, assessment_submissions, assessments, courses, documents,
evaluation_students, evaluations, gradebook_entries, messages,
profiles, rubrics, student_action_plans, student_memories,
students, style_profiles, style_samples, subscriptions,
system_events, teacher_tasks, usage_events, weekly_summaries
```

Todas presentes. Ninguna faltante.

---

## 2. Estado de migraciones

| Local | Remote | Archivo |
|-------|--------|---------|
| 20260307000000 | ✅ | init.sql |
| 20260307000001 | ✅ | style_profiles.sql |
| 20260307000002 | ✅ | documents.sql |
| 20260307000003 | ✅ | rubrics_assessments.sql |
| 20260307000004 | ✅ | memories.sql (1 de 2) |
| 20260307000004 | ⚠️ sin match remoto | messages.sql (2 de 2) |
| 20260307000005 | ✅ | remote_only.sql |
| 20260314000000 | ✅ | fix_usage_insert.sql |
| 20260426020946 | ✅ | remote_only.sql |
| 20260428000000 | ✅ | pseudonymize_students.sql |
| 20260501000000 | ✅ | evaluations_roster.sql |
| 20260501120000 | ✅ | submissions_gradebook.sql |
| 20260501180000 | ✅ | alert_engine.sql |
| 20260501210000 | ✅ | teacher_tasks.sql |
| 20260501220000 | ✅ | messages_links.sql |
| 20260501230000 | ✅ | weekly_summaries.sql |
| 20260501231000 | ✅ | weekly_summaries_alignment.sql |

**⚠️ OBSERVACIÓN BAJO:** Dos archivos con timestamp `20260307000004` (`memories.sql` y `messages.sql`). Uno sin match en historial remoto. Funcionalmente OK — la tabla `messages` existe y opera correctamente. Está documentado en `STRUCTURE_PRESERVATION_CONTRACT.md` como estado conocido. No es un bloqueante.

---

## 3. RLS — 11/11 tablas críticas

| Tabla | RLS |
|-------|-----|
| alerts | ✅ true |
| assessment_submissions | ✅ true |
| courses | ✅ true |
| evaluation_students | ✅ true |
| evaluations | ✅ true |
| gradebook_entries | ✅ true |
| messages | ✅ true |
| students | ✅ true |
| system_events | ✅ true |
| teacher_tasks | ✅ true |
| weekly_summaries | ✅ true |

---

## 4. Políticas RLS — owner-only confirmadas

Todas las tablas críticas tienen 4 políticas (SELECT/INSERT/UPDATE/DELETE) con `auth.uid() = user_id`.

| Tabla | SELECT | INSERT | UPDATE | DELETE |
|-------|--------|--------|--------|--------|
| alerts | ✅ | ✅ | ✅ | ✅ |
| assessment_submissions | ✅ | ✅ | ✅ | ✅ |
| courses | ✅ (ALL) | — | — | — |
| evaluation_students | ✅ | ✅ | ✅ | ✅ |
| evaluations | ✅ | ✅ | ✅ | ✅ |
| gradebook_entries | ✅ | ✅ | ✅ | ✅ |
| messages | ✅ (ALL) | — | — | — |
| system_events | ✅ | ✅ | ✅ | ✅ |
| teacher_tasks | ✅ | ✅ | ✅ | ✅ |
| weekly_summaries | ✅ | ✅ | ✅ | ✅ |

`courses`, `messages`, `students` usan política `ALL` equivalente — no hay exposición.

---

## 5. Índices y constraints clave

### Unique constraints confirmados

| Tabla | Constraint | Columnas |
|-------|-----------|---------|
| alerts | alerts_dedupe_unique | (user_id, dedupe_key) |
| teacher_tasks | teacher_tasks_user_id_dedupe_key_key | (user_id, dedupe_key) |
| weekly_summaries | weekly_summaries_unique_week | (user_id, week_start, week_end) |
| evaluation_students | evaluation_students_unique | (evaluation_id, student_id) |
| assessment_submissions | assessment_submissions_eval_student_unique | (evaluation_student_id) |
| assessment_submissions | assessment_submissions_eval_student_pair | (evaluation_id, student_id) |
| gradebook_entries | gradebook_eval_student_unique | (evaluation_id, student_id) |
| gradebook_entries | gradebook_eval_student_id_unique | (evaluation_student_id) |

### Check constraints confirmados

| Tabla | Constraint |
|-------|-----------|
| evaluation_students | attendance_check, grading_check, submission_check |
| assessment_submissions | status_check |
| gradebook_entries | status_check, source_check |
| alerts | alert_type_check, severity_check, status_check |
| teacher_tasks | priority_check, status_check, task_type_check |
| weekly_summaries | status_check |
| messages | source_type_check, draft_status_check |

### Índices de rendimiento

Confirmados para todas las tablas críticas: índices por (user_id, status), (user_id, created_at), (user_id, evaluation_id), (user_id, student_id), etc. Total ~55 índices en tablas B–G.

---

## 6. Columnas Phase F en messages — confirmadas

| Columna | Tipo | Default |
|---------|------|---------|
| alert_id | uuid | null |
| teacher_task_id | uuid | null |
| source_type | text | 'manual' |
| draft_status | text | 'draft' |
| edited_text | text | null |
| approved_at | timestamptz | null |
| updated_at | timestamptz | now() |

FKs: `alert_id → alerts`, `teacher_task_id → teacher_tasks` (ON DELETE SET NULL)

---

## 7. Columnas Phase G en weekly_summaries — confirmadas

| Columna | Tipo | Default | Nullable |
|---------|------|---------|----------|
| summary_text | text | null | YES |
| counts | jsonb | '{}' | NO |
| highlights | jsonb | '[]' | NO |
| risks | jsonb | '[]' | NO |
| recommended_actions | jsonb | '[]' | NO |
| source_snapshot | jsonb | '{}' | NO |
| reviewed_at | timestamptz | null | YES |
| archived_at | timestamptz | null | YES |

---

## 8. Verificación de rutas compiladas

| Ruta | Tipo | Estado |
|------|------|--------|
| / | Static | ✅ |
| /login | Static | ✅ |
| /signup | Static | ✅ |
| /app | Dynamic | ✅ |
| /app/alertas | Dynamic | ✅ |
| /app/billing | Static | ✅ |
| /app/comunicaciones | Dynamic | ✅ |
| /app/cursos | Dynamic | ✅ |
| /app/cursos/[id] | Dynamic | ✅ |
| /app/cursos/[id]/alumno/[studentId] | Dynamic | ✅ |
| /app/estilo | Dynamic | ✅ |
| /app/evaluaciones | Dynamic | ✅ |
| /app/evaluaciones/[id] | Dynamic | ✅ |
| /app/evaluar | Dynamic | ✅ |
| /app/informes | Dynamic | ✅ |
| /app/pendientes | Dynamic | ✅ |
| /app/resumen-semanal | Dynamic | ✅ |
| /api/payments/* | Dynamic | ✅ |

**21 rutas compiladas. 0 errores.**

---

## 9. Navegación sidebar desktop

| Item | Href | Ícono | Estado |
|------|------|-------|--------|
| Inicio | /app | LayoutDashboard | ✅ |
| Informes | /app/informes | FileText | ✅ |
| Evaluar | /app/evaluar | CheckSquare | ✅ |
| Evaluaciones | /app/evaluaciones | ClipboardList | ✅ |
| Alertas | /app/alertas | Bell | ✅ |
| Pendientes | /app/pendientes | ListTodo | ✅ |
| Resumen | /app/resumen-semanal | BarChart3 | ✅ |
| Comunicaciones | /app/comunicaciones | MessageSquare | ✅ |
| Cursos | /app/cursos | Users | ✅ |
| Mi Estilo | /app/estilo | PenTool | ✅ (separado) |
| Plan y Uso | /app/billing | CreditCard | ✅ (footer) |

---

## 10. QA de flujo funcional por código

### A — Cursos y alumnos
- `getCourses()` filtra `user_id` via RLS ✅
- `students` tiene `user_id` + `course_id` FKs ✅
- API `/api/students` existe ✅

### B — Evaluaciones grupales
- `createEvaluationWithRoster` (evaluations.ts:69) ✅
- `syncEvaluationRoster` (evaluations.ts:269) — agrega faltantes sin duplicar ✅
- Rutas `/app/evaluaciones` y `/app/evaluaciones/[id]` compilan ✅
- Unique constraint `evaluation_students_unique(evaluation_id, student_id)` ✅

### C — Submissions / Gradebook
- `syncEvaluationSubmissions` (gradebook.ts:57) ✅
- `updateSubmission` sincroniza `submission_status` (gradebook.ts:202) ✅
- `upsertGradebookEntry` sincroniza `grading_status` (gradebook.ts:252) ✅
- Ausencia no implica nota cero — regla explícita ✅
- Unique `assessment_submissions_eval_student_unique(evaluation_student_id)` ✅
- Unique `gradebook_eval_student_id_unique(evaluation_student_id)` ✅

### D — Motor de alertas
- `runAlertEngineForEvaluation` implementa 5 reglas ✅
  - student_absent, missing_submission, pending_grade, pending_review, evaluation_incomplete
- `upsertAlert` devuelve "active" si ya existe open/in_progress — no duplica system_event ✅
- `resolveStaleAlert` cubre open Y in_progress ✅
- `dedupe_key` único por (user_id, dedupe_key) ✅
- No hay IA en el motor ✅

### E — Pendientes
- `runTaskEngineFromAlerts` convierte alertas abiertas en teacher_tasks ✅
- `ALERT_TASK_MAP` cubre 5 tipos de alertas ✅
- Dedupe `task:{alert_id}:{task_type}` ✅
- `updateTeacherTaskStatus` setea `completed_at`/`dismissed_at` correctamente ✅
- Fase E NO reabre tareas closed — diseño intencional ✅
- No hay IA en el motor ✅

### F — Comunicaciones desde alertas y tareas
- `generateMessageFromTask` y `generateMessageFromAlert`: IA solo al presionar botón ✅
- Dedupe por `teacher_task_id` / `alert_id` + `draft_status != 'discarded'` ✅
- Guardrail: si no hay `student_id`, botón no se muestra ✅
- No envía email real, no WhatsApp ✅
- No cambia status de alerta/tarea al generar mensaje ✅
- `source_type` y `draft_status` visibles en `/app/comunicaciones` ✅
- `generateMessage` (wizard manual) no se tocó ✅
- `assertWithinPlanLimit` antes de cada `generateContent` ✅
- `usage_events` insertado post-generación ✅

### G — Resumen semanal
- `generateWeeklySummary`: determinístico, sin IA, upsert idempotente ✅
- Conteo de evaluations, alerts, tasks, messages, ausentes, faltantes, notas pendientes ✅
- `source_snapshot` guarda IDs usados ✅
- `isExisting` detectado con `.maybeSingle()` antes de upsert ✅
- `generateWeeklySummaryNarrative`: IA solo al presionar botón ✅
- `assertWithinPlanLimit` en narrativa IA ✅
- `updateWeeklySummaryStatus`: `reviewed_at`/`archived_at` seteados correctamente ✅
- Unique `(user_id, week_start, week_end)` ✅

---

## 11. QA de seguridad y privacidad

| Check | Resultado |
|-------|-----------|
| `GEMINI_API_KEY` solo en archivos server (`/actions/`, `/lib/ai/`) | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` solo en `/api/payments/webhook/route.ts` | ✅ |
| No `SERVICE_ROLE_KEY` en componentes cliente | ✅ |
| No `createClient` de servidor importado en componentes cliente | ✅ |
| Todas las server actions validan `auth.getUser()` | ✅ |
| Queries filtran por `user_id` | ✅ |
| No hay llamadas IA automáticas al cargar páginas | ✅ |
| No hay envío externo automático (email, WhatsApp) | ✅ |
| `client.ts` usa solo ANON key (NEXT_PUBLIC) | ✅ |
| AI graph nodes (`grading/nodes.ts`, `report/nodes.ts`) no importados en cliente | ✅ |
| `prompts/v1/` preservado con `.keep`, `message-from-alert.md`, `message-from-task.md` | ✅ |
| Prompts de comunicación no incluyen nombres de alumnos sensibles | ✅ |
| No hay diagnóstico médico/psicológico en prompts | ✅ |

---

## 12. QA de costos

| Función IA | Plan Guard | Usage Event | Gatillo |
|-----------|-----------|------------|---------|
| `generateMessage` (wizard) | ✅ | ✅ | Botón docente |
| `generateMessageFromTask` | ✅ | ✅ | Botón docente |
| `generateMessageFromAlert` | ✅ | ✅ | Botón docente |
| `generateWeeklySummaryNarrative` | ✅ | ✅ | Botón docente |
| `grading` (nodes) | ✅ | ✅ | Acción docente |
| `memory` | ✅ | ✅ | Acción docente |
| `style` | ✅ | ✅ | Acción docente |
| `report` | ✅ | ✅ | Acción docente |

**Sin IA:** runAlertEngineForEvaluation, runTaskEngineFromAlerts, generateWeeklySummary (datos), syncEvaluationRoster, syncEvaluationSubmissions, todos los engines determinísticos ✅

---

## 13. Resultados de herramientas

| Herramienta | Resultado |
|------------|-----------|
| `npm run lint` | ✅ 0 errores, 0 warnings |
| `npm run build` | ✅ 21 páginas, 0 errores |
| `npm test` (`tsc --noEmit`) | ✅ 0 errores |
| `npm run audit:prompts` | ⚠️ Script no existe (BAJO) |

---

## 14. Riesgos detectados

| ID | Clasificación | Descripción | Acción recomendada |
|----|--------------|-------------|-------------------|
| R1 | BAJO | Dos archivos locales con timestamp `20260307000004` (`memories.sql` y `messages.sql`). El historial remoto muestra uno sin match. Funcionalmente OK — ambas tablas existen. Documentado en STRUCTURE_PRESERVATION_CONTRACT. | No acción. Documentar en CHANGELOG si se quiere limpiar historial en el futuro. |
| R2 | BAJO | `audit:prompts` script no existe en package.json. | Opcional: agregar script en Fase H o posterior. |
| R3 | BAJO | Supabase CLI en v2.84.4 (disponible v2.95.4). | Actualizar en una sesión separada (`npm install supabase@latest`). No bloquea piloto. |
| R4 | BAJO | Mensajes no tienen unique constraint DB para deduplicación de alert/task — solo deduplicación en código. | Aceptable para piloto. Si escala, agregar `UNIQUE(user_id, teacher_task_id)` WHERE NOT NULL en Fase posterior. |
| R5 | BAJO | `COST_GUARDRAILS.md` menciona "Cron o acción docente" para resumen semanal. Solo se implementó acción docente (Fase G spec). | Cron es funcionalidad futura (Fase G+ o H). No bloquea piloto. |

---

## 15. Bloqueantes

**NINGUNO.**

No hay bugs bloqueantes, secretos expuestos, IA automática no deseada, ni envíos externos reales.

---

## 16. Recomendaciones antes del piloto

1. **Crear al menos un docente de prueba** en la UI con datos reales antes del primer piloto.
2. **Configurar límites del plan** en `usage_events` para el docente piloto (plan `pro` recomendado).
3. **Generar el perfil de estilo** (`/app/estilo`) antes de usar comunicaciones — mejora la calidad de textos IA.
4. **Ejecutar Detectar alertas** y **Generar pendientes** secuencialmente (no simultaneamente) para el primer ciclo.
5. **Revisar el Resumen semanal** los lunes para establecer hábito de uso.
6. **Monitorear `usage_events`** en Supabase la primera semana para detectar patrones anómalos.

---

## 17. Checklist manual de piloto

Ejecutar este flujo en UI para validar la cadena completa:

### Configuración inicial
- [ ] 1. Ir a `/app/cursos` → crear curso **"4°B"**
- [ ] 2. En el curso 4°B → agregar alumno **"Anita García"**
- [ ] 3. En el curso 4°B → agregar alumno **"Juan Pérez"**
- [ ] 4. Ir a `/app/evaluaciones` → crear evaluación **"Prueba 2 Matemática"** asociada a 4°B
- [ ] 5. Confirmar que el roster se creó automáticamente con Anita y Juan

### Flujo de evaluación
- [ ] 6. En `/app/evaluaciones/[id]` → marcar a **Anita como Ausente**
- [ ] 7. Sincronizar submissions/gradebook (botón en la página)
- [ ] 8. Marcar a **Juan como Presente** y submission_status = **submitted** (con nota pendiente)
- [ ] 9. Confirmar que el gradebook muestra a Juan en estado pendiente de nota

### Motor de alertas y pendientes
- [ ] 10. Pulsar **"Detectar alertas"** desde `/app/evaluaciones/[id]`
- [ ] 11. Ir a `/app/alertas` → confirmar alertas:
  - `student_absent` para Anita
  - `pending_grade` para Juan  
  - `evaluation_incomplete` para Prueba 2 Matemática
- [ ] 12. Pulsar **"Generar pendientes"** desde `/app/alertas` o `/app/evaluaciones/[id]`
- [ ] 13. Ir a `/app/pendientes` → confirmar tareas:
  - "Revisar ausencia en evaluación" (Anita)
  - "Registrar nota pendiente" (Juan)
  - "Cerrar evaluación incompleta"

### Comunicaciones
- [ ] 14. En `/app/pendientes` → en la tarea de Anita → pulsar **"Redactar comunicación"**
- [ ] 15. Esperar generación del borrador (5-15 segundos)
- [ ] 16. Ir a `/app/comunicaciones` → confirmar que aparece el borrador con:
  - Badge **Origen: Pendiente**
  - Badge **Borrador**
- [ ] 17. Copiar el mensaje → confirmar que el estado cambia a **Copiado**

### Resumen semanal
- [ ] 18. Ir a `/app/resumen-semanal` → pulsar **"Generar resumen semanal"**
- [ ] 19. Confirmar que el card muestra:
  - Texto determinístico (`summary_text`)
  - Métricas (alertas, pendientes, evaluaciones, comunicaciones)
  - Mini-stats (alumnos ausentes, entregas faltantes, notas pendientes)
- [ ] 20. En el card expandido → pulsar **"Generar narrativa con IA"**
- [ ] 21. Confirmar narrativa IA generada (máximo 300 palabras)
- [ ] 22. Pulsar **"Marcar revisado"** → confirmar estado cambia a **Revisado**

### Verificación de aislamiento de datos
- [ ] 23. Crear un segundo usuario (browser incógnito / otra cuenta)
- [ ] 24. Confirmar que NO ve el curso, alumnos, alertas, ni resumen del usuario 1

---

## 18. Veredicto final

```
╔══════════════════════════════════════════════════════════╗
║                                                          ║
║   LISTO PARA PILOTO CON OBSERVACIONES MENORES            ║
║                                                          ║
║   Fases A–G: COMPLETADAS ✅                              ║
║   Lint: 0 errores, 0 warnings ✅                         ║
║   Build: 21 rutas, 0 errores ✅                          ║
║   TypeScript: 0 errores ✅                               ║
║   RLS: 11/11 tablas críticas ✅                          ║
║   Políticas: owner-only en todas las tablas ✅           ║
║   Secretos: ninguno expuesto al cliente ✅               ║
║   IA automática: NINGUNA ✅                              ║
║   Envíos externos automáticos: NINGUNO ✅                ║
║   Bloqueantes: 0 ✅                                      ║
║   Observaciones menores: 5 (todas BAJO) ✅               ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
```

Las 5 observaciones son de bajo impacto y no afectan la seguridad, integridad de datos ni experiencia del docente piloto. El sistema está técnicamente sano y puede entrar a piloto real.

---

*Documento generado automáticamente por QA Global. Válido para la versión del código al 2026-05-02.*
