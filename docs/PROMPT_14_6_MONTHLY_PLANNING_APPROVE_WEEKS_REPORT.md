# PROMPT 14.6 — Aprobar y editar semanas Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Implementar la revisión docente del mapa mensual propuesto: cada semana puede verse, editarse inline y aprobarse individualmente. Las actions existentes se endurecen con ownership pre-check y status guards.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `updateMonthlyPlanWeek` sin status guard | ❌ Permitía editar `generated/in_use/completed/archived` | Corregido — query pre-check |
| `approveMonthlyPlanWeek` sin pre-check | ❌ Aprobaba cualquier semana sin leer estado actual | Corregido — idempotente + status guard |
| `revalidatePath` no invalida ruta específica | ⚠️ Solo invalidaba `/app/planificacion-mensual` | Corregido — añade `/${week.plan_id}` |
| `MonthlyPlanWeeksMap` solo vista estática | ❌ Sin edición ni aprobación | Refactorizado — usa `MonthlyPlanWeekCard` |
| Errores técnicos en UI | ✅ Ya corregido en 14.5A | Sin cambios adicionales |
| service_role / getSession | ✅ No usados | Sin cambios |

---

## 3. Server actions endurecidas

### `updateMonthlyPlanWeek`

**Antes:** actualizaba directamente con `.eq("user_id", user.id)` sin verificar estado.

**Después:**
1. Lee `{ id, status, plan_id }` del registro con doble filtro `id + user_id`.
2. Si no existe → `"Semana no encontrada o no autorizada."`.
3. Si `status` ∉ `["proposed", "approved"]` → `"Esta semana ya no se puede editar en su estado actual."`.
4. Ejecuta el update con el mismo doble filtro.
5. `revalidatePath` en `/app/planificacion-mensual` **y** en `/app/planificacion-mensual/${week.plan_id}`.

Estados editables: `proposed`, `approved`.  
Estados bloqueados: `generating`, `generated`, `in_use`, `completed`, `archived`.

### `approveMonthlyPlanWeek`

**Antes:** aplicaba `update` directamente sin leer estado previo.

**Después:**
1. Lee `{ id, status, plan_id }` con doble filtro `id + user_id`.
2. Si no existe → `"Semana no encontrada o no autorizada."`.
3. Si `status === "approved"` → retorna `{ ok: true }` idempotente.
4. Si `status !== "proposed"` → `"Esta semana no puede aprobarse en su estado actual."`.
5. Aplica `{ status: "approved", approved_at: new Date().toISOString() }`.
6. `revalidatePath` en ambas rutas.

---

## 4. UX implementada

### Card de semana (`MonthlyPlanWeekCard`)

- Header: "Semana N" + badge de estado con colores semánticos + etiqueta descriptiva.
- Border verde (`border-green-200`) para semanas aprobadas.
- Botón "Editar" visible solo en estados `proposed` y `approved`.
- Secciones de vista: Objetivos, Contenidos, Actividades sugeridas, Notas del docente.
- Footer siempre visible (excepto en modo edición):
  - Si `proposed`: botón "Aprobar semana" con spinner "Aprobando…".
  - Si `approved`: texto verde "Semana aprobada por el docente" con ícono `CheckCircle2`.
  - Si estado bloqueado: texto "Solo lectura" con ícono `Lock` y aviso descriptivo.

### Edición inline (`MonthlyPlanWeekEditForm`)

- Se activa al presionar "Editar" — formulario aparece dentro de la card.
- Campos: Nombre de la semana (Input), Objetivos (Textarea), Contenidos (Textarea), Actividades sugeridas (Textarea), Notas del docente (Textarea).
- Contadores de caracteres en tiempo real con semáforo de colores:
  - Normal: `text-muted-foreground`
  - >90% del límite: `text-amber-600`
  - Superado: `text-destructive font-medium`
- Botón "Guardar cambios" deshabilitado si excede límites o `isPending`.
- Error inline si la action retorna `ok: false`.
- Al guardar: `toast.success`, `router.refresh()`, cierra el formulario.
- Botón "Cancelar" restaura la vista sin guardar.

### Estados bloqueados

- `generating`: "Generando materiales — no editable en este momento"
- `generated`: "Materiales ya generados — solo lectura"
- `in_use`: "Semana en uso — solo lectura"
- `completed`: "Semana completada — solo lectura"
- `archived`: "Semana archivada — solo lectura"

Sin botones de edición ni aprobación en estados bloqueados.

---

## 5. Validaciones cliente/servidor

| Campo | Límite | Cliente | Servidor |
|---|---|---|---|
| `week_label` | 200 chars | Contador + botón deshabilitado | `assertTextWithinLimit` (vía `monthlyPlanningWeekField` implícito) |
| `proposed_objectives` | `monthlyPlanningWeekField` (2.000) | Contador + botón deshabilitado | `assertTextWithinLimit` |
| `proposed_content` | `monthlyPlanningWeekField` (2.000) | Contador + botón deshabilitado | `assertTextWithinLimit` |
| `proposed_activities` | `monthlyPlanningWeekField` (2.000) | Contador + botón deshabilitado | `assertTextWithinLimit` |
| `teacher_notes` | `monthlyPlanningTeacherNotes` (2.000) | Contador + botón deshabilitado | `assertTextWithinLimit` |
| Status editable | `proposed/approved` | Botón "Editar" oculto | Status guard pre-update |
| Status aprobable | `proposed` | Botón "Aprobar" oculto si ≠ proposed | Status guard pre-approve |

---

## 6. Seguridad

- Ownership verificado con `.eq("user_id", user.id)` antes de toda escritura.
- Status guard: lectura de BD antes de update/approve → no puede manipular semanas de otros ni estados inválidos.
- Sin service role, sin `getSession()`.
- Errores controlados: ningún `error.message` técnico expuesto al usuario.
- No se loggea contenido curricular en ningún componente nuevo.
- IDs técnicos no visibles en la UI.

---

## 7. Qué NO se implementó todavía

- **Generación de materiales por semana**: PROMPT 14.7+.
- **Créditos IA en aprobación**: no aplica (sin IA).
- **IA en edición**: no aplica.
- **Tests / presentaciones / imágenes**: fuera de alcance.
- **Upload PDF/DOCX**: solo texto.
- **Estado del plan al aprobar todas las semanas**: se mantiene `map_proposed`; el plan pasará a `in_progress` en fase de generación de materiales.
- **Eliminar / archivar semanas**: acciones server existen (`setMonthlyPlanWeekStatus`), UI en etapa posterior.

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — `/app/planificacion-mensual/[id]` presente como ruta dinámica |

---

## 9. Próximo paso recomendado

**PROMPT 14.7** — Generación de materiales por semana: desde cada semana aprobada, el docente puede generar materiales (plan de clase, guía, etc.) usando Créditos IA, con el estado de semana avanzando a `generating → generated`.
