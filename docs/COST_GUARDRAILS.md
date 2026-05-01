# PROFEA — Guardrails de Costo de IA

## Regla fundamental

**80% determinístico — 20% IA bajo demanda**

La mayoría de las operaciones del sistema se resuelven con SQL, TypeScript y reglas explícitas. La IA solo se invoca cuando aporta valor real que no puede obtenerse de otra manera.

---

## Lo que NO usa IA (determinístico puro)

Estas operaciones se resuelven con SQL y TypeScript, sin llamar a ningún modelo:

| Operación | Cómo se resuelve |
|-----------|-----------------|
| Detectar que un alumno no rindió | Query SQL: `evaluation_students.status = 'missing'` |
| Crear alerta básica | Insert en `alerts` desde regla TypeScript |
| Crear tarea automática docente | Insert en `teacher_tasks` desde regla TypeScript |
| Calcular evaluación incompleta | Query SQL: `assessment_submissions` sin nota |
| Calcular correcciones pendientes | Query SQL: `assessments` sin `final_grade` |
| Calcular notas faltantes | Query SQL: `gradebook_entries` vacíos post-fecha |
| Detectar feedback sin aprobar | Query SQL: `assessments.ai_suggestion_json` no confirmado |
| Detectar documento pendiente | Query SQL: `documents` por estado y fecha |
| Detectar tarea vencida | Query SQL: `teacher_tasks.due_date < now()` |
| Calcular uso del plan | Query SQL sobre `usage_events` |
| Autenticación y autorización | Supabase Auth + RLS |
| Navegación y routing | Next.js |

---

## Lo que SÍ puede usar IA (bajo demanda, con aprobación docente)

La IA se invoca únicamente cuando el docente lo solicita explícitamente o cuando la operación requiere lenguaje natural de alta calidad:

| Operación | Modelo recomendado | Gatillo |
|-----------|--------------------|---------|
| Redactar comunicación al apoderado | gemini-2.5-flash | Acción docente |
| Generar feedback personalizado por alumno | gemini-2.5-flash + revisor | Acción docente |
| Crear reforzamiento pedagógico | gemini-2.5-flash | Acción docente |
| Sugerir actividades remediales | gemini-2.5-flash | Acción docente |
| Resumen semanal conectado | gemini-2.5-flash | Cron o acción docente |
| Revisar calidad pedagógica de una evaluación | gemini-2.5-flash + revisor | Gatillo explícito |
| Reescribir contenido en estilo del profesor | gemini-2.5-flash | Acción docente |
| Crear preguntas por Objetivo de Aprendizaje | gemini-2.5-flash | Acción docente |
| Crear recursos desde planificación | gemini-2.5-flash | Acción docente |
| Generar informe de alumno | gemini-2.5-flash | Acción docente |
| Generar memoria del alumno | gemini-2.5-flash | Acción docente |

---

## Gatillos para modelos más costosos o revisores fuertes

Solo escalar a modelos más potentes o activar el nodo revisor cuando:

| Condición | Acción |
|-----------|--------|
| Comunicación sensible (disciplina, salud, situación familiar) | Activar revisor + usar flash en lugar de lite |
| Documento institucional formal | Activar revisor + double-check |
| Situación de inclusión o adecuación curricular | Activar revisor explícito |
| Export final que el docente enviará como PDF oficial | Revisor final obligatorio |
| Reclamo de nota o situación de conflicto | Revisor + aprobación docente explícita |
| Revisión pedagógica solicitada explícitamente | Activar quality checker (Fase J) |

---

## Cómo evitar costos innecesarios

### Reglas de no-llamada

- **No llamar IA por cada alerta** — las alertas son determinísticas.
- **No llamar IA por cada microacción** — marcar asistencia, registrar nota, completar tarea: todo es SQL.
- **No generar contenido automático sin solicitud docente** — el sistema propone; el docente activa.
- **No repetir llamadas IA para el mismo output** — guardar resultado en DB (`output_text`, `ai_suggestion_json`) y reutilizar.
- **No usar revisor en outputs de bajo riesgo** — el revisor solo aplica a feedback de alumnos y documentos formales.

### Reutilización de datos

- `style_profiles` se genera una vez y se reutiliza en todas las comunicaciones/documentos posteriores.
- `student_memories` se acumula progresivamente y se inyecta como contexto sin regenerar.
- `rubrics` se definen una vez y se reutilizan en múltiples evaluaciones.
- `assessments.ai_suggestion_json` persiste para no regenerar si el docente quiere revisar.

### Tracking de consumo

El sistema ya cuenta con infraestructura de tracking en `usage_events`. Cada llamada IA que genere valor para el docente registra un evento. Esto permite:
- Aplicar límites por plan (free: 10, pro: 200, premium: 600).
- Identificar features con costo alto para optimizar.
- Detectar abusos o loops accidentales.

---

## Impacto esperado de costo por fase

| Fase | Descripción | Costo IA esperado |
|------|-------------|-------------------|
| A | Estabilización y contrato | **Nulo** — solo documentación |
| B | Evaluaciones grupales + roster | **Casi cero** — solo DB y UI |
| C | Submissions + gradebook | **Bajo** — posible IA para sugerir nota, bajo demanda |
| D | Motor de alertas | **Casi cero** — lógica determinística |
| E | Tareas automáticas docentes | **Casi cero** — lógica determinística |
| F | Comunicaciones desde alertas | **Bajo** — IA solo cuando el docente redacta |
| G | Resumen semanal conectado | **Bajo** — una llamada IA por semana por docente |
| H | Banco de preguntas + recursos | **Medio controlado** — generación bajo demanda con cache |
| I | Reforzamiento automático | **Medio controlado** — sugerencias bajo demanda |
| J | Quality checker pedagógico | **Controlado bajo gatillo** — solo cuando se solicita revisión |
| K | Documentos institucionales conectados | **Bajo/medio** — generación formal con revisor |

---

## Regla de oro

> Si la respuesta puede obtenerse con una query SQL, no se llama a ningún modelo.
> Si el output requiere lenguaje natural de calidad pedagógica, se llama IA bajo demanda con aprobación docente.
