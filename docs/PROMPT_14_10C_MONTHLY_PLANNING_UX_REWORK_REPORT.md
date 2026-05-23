# PROMPT 14.10C — Corrección UX Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Corregir la experiencia de usuario base del módulo Planificación mensual: agregar navegación en sidebar, mostrar el asistente de creación directamente al entrar al módulo (sin modal), incorporar el documento base en el flujo inicial, corregir el campo de clases/horas, mejorar cards del listado, preparar contexto de curso y mejorar diseño visual general.

---

## 2. Problemas detectados (QA visual)

| # | Problema |
|---|---|
| 1 | No aparecía la sección **Planificación** en sidebar ni nav mobile |
| 2 | Para crear planificación había que abrir un modal — no visible al entrar |
| 3 | Documento base no estaba en el flujo inicial de creación |
| 4 | Campo horas/clases per semana era incómodo (ya era number, pero sin guía clara) |
| 5 | Objetivo general no mostraba advertencia si el docente pegaba temario completo |
| 6 | Cards del listado mostraban textos completos |
| 7 | Sin preparación para contexto del curso en formulario |

---

## 3. Cambios de navegación

**`src/lib/navigation.ts`:**
- Agregado `"planificacion"` a `NavigationGroupId`, `NAVIGATION_GROUP_IDS` y `DEFAULT_EXPANDED_GROUPS` (expandido por defecto).

**`src/components/app-sidebar.tsx`:**
- Agregado import `CalendarDays`.
- Nuevo grupo entre "Seguimiento" y "Materiales":
  ```typescript
  { id: "planificacion", title: "Planificación", items: [
    { name: "Planificación mensual", href: "/app/planificacion-mensual", icon: CalendarDays }
  ]}
  ```

**`src/components/mobile-nav-drawer.tsx`:**
- Mismo grupo agregado en la misma posición.
- Agregado import `CalendarDays`.

---

## 4. Nuevo asistente inicial (`MonthlyPlanWizard`)

**`src/components/monthly-planning/monthly-plan-wizard.tsx`** — NUEVO

Wizard de 2 pasos visible directamente en la página, sin modal:

**Paso 1 — Datos del mes:**
- Asignatura (requerida)
- Nivel/Grado
- Curso (opcional, con caja de contexto del curso)
- Mes de planificación (requerido)
- Semanas: toggle 4/5
- Clases u horas por semana (`type="number"`, min=1, max=20, width reducido)
- Objetivo general breve (con advertencia si > 400 chars, error si > 1500)
- Estilo de trabajo
- Enfoque inclusivo (checkbox)
- Modo IA (Ahorro / Estándar / Completo)

**Paso 2 — Documento base:**
- Nombre del documento (requerido si hay contenido)
- Tipo: OA/Currículum, Temario, Pauta UTP, Planificación institucional, Programa, Otro
- Contenido del documento (textarea max 8000 chars)
- Puede omitirse y agregarse después

**Redirección tras crear:**
`router.push("/app/planificacion-mensual/${planId}")` — lleva directamente al detalle.

---

## 5. Documento base desde el inicio

- Integrado en Paso 2 del wizard.
- Usa `createMonthlyPlanWithDocument` (nueva server action).
- Si el documento falla, el plan recién creado se elimina como transacción compensatoria → retorna error controlado.
- Si no hay documento, se crea solo el plan (flujo normal).

---

## 6. Corrección campo horas/clases

- Ya era `type="number"` con `min={1} max={20}`, pero sin guía de texto.
- Ahora incluye texto de ayuda: "Esto ayuda a distribuir mejor los contenidos del mes."
- Width reducido (`w-32`) para que no se vea como un campo de texto largo.
- Placeholder: "Ej: 3"

---

## 7. Mejoras visuales

**Objetivo general:**
- Label: "Objetivo general breve del mes (opcional)"
- Placeholder: "Ej: Fortalecer lectura inicial y comprensión de textos breves."
- Ayuda: "Escribe una frase breve. El temario completo va en Documento base."
- Advertencia ámbar cuando > 400 chars: "Si estás pegando un temario completo, usa la sección Documento base del siguiente paso."
- Contador con semáforo: normal → ámbar (>400) → rojo (>1500)

**Cards del listado (`MonthlyPlanList`):**
- Objetivo: `line-clamp-2` — ya existía, reforzado.
- Empty state: reemplazado por mensaje con enlace ancla al wizard — no más `NewMonthlyPlanButton` dentro del empty state.
- Label horas: "clases/sem" en vez de "h/sem".

**Wizard — diseño:**
- Header con gradiente suave, icono, stepper visual (Paso 1/2).
- Caja de contexto del curso en azul suave cuando hay curso seleccionado.
- Footer con botón Siguiente / Atrás / Crear planificación.
- `id="monthly-plan-wizard"` para scroll-to desde botón "Nueva planificación".

**`NewMonthlyPlanButton`:**
- Ya no abre modal — hace scroll suave al wizard y enfoca el campo asignatura.
- Eliminados: `Dialog`, `MonthlyPlanForm`, `useAuth`, `AuthRequiredDialog`, `useState` para modal.

---

## 8. Contexto de curso

**`getMonthlyPlanningCourseContext(courseId)` en `monthly-planning.ts`:**
- `getUser()` — sin service role.
- Verifica ownership del curso (`.eq("user_id", user.id)`).
- Consultas paralelas:
  - `students` COUNT por `course_id`
  - `alerts` COUNT por `course_id` + `status = "open"`
  - `teacher_tasks` COUNT por `course_id` + `status = "open"`
- Retorna `{ studentCount, openAlerts, pendingTasks }` o `null` si no hay acceso.

**En UI:**
- Cuando el docente selecciona un curso, aparece caja informativa con los datos disponibles.
- Mensaje: "Profe A+ usará información disponible del curso para adaptar mejor la planificación."
- Datos de alumnos, alertas y tareas pendientes mostrados si > 0.
- Carga asíncrona sin setState síncrono en effect (usa `contextLoadedFor` como flag).

**Pendiente para PROMPT 14.10D:**
- Integrar `getMonthlyPlanningCourseContext` en el prompt IA de `analyzeMonthlyPlanDocument` para que las semanas reflejen el contexto del curso.

---

## 9. Seguridad

| Check | Resultado |
|---|---|
| Service role en funciones nuevas | ❌ Ninguna |
| `getSession()` | ❌ Ninguna |
| `error.message` expuesto al usuario | ❌ Solo mensajes controlados en código nuevo |
| Secrets en tracked files | ❌ Ninguno |
| Producción Supabase tocada | ❌ No |
| Migraciones remotas ejecutadas | ❌ No |
| Push realizado | ❌ No |

Los 3 hits de `err.message` encontrados en `monthly-planning.ts` (líneas 1110, 1418, 1688) son preexistentes y aprobados en PROMPT 14.9A — están dentro de cadenas de error controladas en funciones AI.

---

## 10. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — 49 páginas |

---

## 11. Qué queda pendiente

- **PROMPT 14.10D:** Integrar contexto del curso en el prompt IA de análisis de documento → semanas más contextualizadas.
- **Generación multi-semana seleccionada:** Fase posterior (botón "Generar varias semanas").
- **Colapsable para documento base en detalle:** El bloque de documentos en la página de detalle puede mejorar visualmente (colapsable).
- **Query params para filtro de estado en weeks map:** Posterior.

---

## 12. Próximo paso recomendado

**PROMPT 14.10D** — Integrar el contexto del curso (`getMonthlyPlanningCourseContext`) en el prompt IA de `analyzeMonthlyPlanDocument` para que el mapa semanal propuesto refleje el número de estudiantes, alertas y tareas del curso seleccionado.
