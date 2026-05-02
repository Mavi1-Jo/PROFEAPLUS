# Prompt: message-from-alert (v1)

**Propósito:** Generar comunicación al apoderado a partir de una alerta detectada.
**Usado en:** `generateMessageFromAlert()` en `src/app/actions/messages.ts`
**Modelo:** gemini-2.5-flash
**Formato de salida:** JSON `{ subject, body, call_to_action }`

## Variables de contexto

| Variable | Descripción |
|----------|-------------|
| `alert_type` | Tipo de alerta (student_absent, missing_submission, etc.) |
| `alert_title` | Título de la alerta |
| `student_name` | Nombre completo del alumno |
| `course_name` | Nombre del curso |
| `evaluation_title` | Título de la evaluación (si aplica) |
| `style_summary` | Perfil de estilo del docente (si existe) |

## Reglas del prompt

Iguales al prompt `message-from-task` (ver ese archivo).

## Mapeo alert_type → message_type

| alert_type | message_type | tone |
|------------|-------------|------|
| student_absent | atraso | cercano |
| missing_submission | atraso | cercano |
| pending_grade | aviso | neutral |
| pending_review | aviso | neutral |

## Guardrail

- `evaluation_incomplete` (sin student_id) NO genera comunicación.
  El botón no se muestra en UI para alertas sin alumno específico.

## Nota de implementación

El prompt está implementado inline en `generateMessageFromAlert()`.
Este archivo es documentación de referencia.
