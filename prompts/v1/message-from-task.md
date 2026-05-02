# Prompt: message-from-task (v1)

**Propósito:** Generar comunicación al apoderado a partir de una tarea docente.
**Usado en:** `generateMessageFromTask()` en `src/app/actions/messages.ts`
**Modelo:** gemini-2.5-flash
**Formato de salida:** JSON `{ subject, body, call_to_action }`

## Variables de contexto

| Variable | Descripción |
|----------|-------------|
| `task_type` | Tipo de tarea (contact_guardian, review_absence, etc.) |
| `task_description` | Descripción del tipo en español |
| `student_name` | Nombre completo del alumno |
| `course_name` | Nombre del curso |
| `evaluation_title` | Título de la evaluación (si aplica) |
| `task_title` | Título de la tarea docente |
| `recommended_next_step` | Paso siguiente sugerido |
| `style_summary` | Perfil de estilo del docente (si existe) |

## Reglas del prompt

1. NO culpar al alumno ni al apoderado.
2. NO diagnosticar ni sancionar.
3. NO usar lenguaje amenazante ni sancionador.
4. Proponer coordinación y apoyo mutuo.
5. Tono empático, cálido y profesional.
6. Español chileno profesional.
7. 1-3 párrafos cortos.
8. Incluir saludo inicial y cierre cordial.
9. Terminar con llamado a coordinar.
10. En situaciones sensibles (ausencia, entrega faltante): tono aún más cuidadoso.

## Mapeo task_type → message_type

| task_type | message_type | tone |
|-----------|-------------|------|
| contact_guardian | atraso | cercano |
| review_absence | atraso | cercano |
| schedule_makeup | aviso | cercano |
| grade_submission | aviso | neutral |
| review_pending_feedback | aviso | neutral |
| manual | aviso | neutral |

## Nota de implementación

El prompt está implementado inline en `generateMessageFromTask()`.
Este archivo es documentación de referencia. Si se migra a prompts externos,
usar este archivo como base.
