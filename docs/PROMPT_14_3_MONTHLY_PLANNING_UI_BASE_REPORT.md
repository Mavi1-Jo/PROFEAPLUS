# PROMPT 14.3 — UI base Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Crear la UI base de la sección `/app/planificacion-mensual`:
- Página protegida con encabezado
- Lista de planificaciones con estado vacío
- Botón "Nueva planificación"
- Formulario de creación conectado a `createMonthlyPlan`

Sin IA, sin créditos, sin documento curricular, sin generación de semanas.

---

## 2. Archivos creados

| Archivo | Propósito |
|---|---|
| `src/app/app/planificacion-mensual/page.tsx` | Página server component; obtiene usuario, planes y cursos en paralelo |
| `src/components/monthly-planning/monthly-plan-list.tsx` | Lista de cards + estado vacío con CTA |
| `src/components/monthly-planning/new-monthly-plan-button.tsx` | Botón que abre Dialog; protección de auth; dos variantes (default/empty-state) |
| `src/components/monthly-planning/monthly-plan-form.tsx` | Formulario controlado con `useTransition`; llama `createMonthlyPlan` |

---

## 3. UX implementada

### Página
- Server component que llama `getMonthlyPlans()` + `getCourses()` en paralelo para usuarios autenticados
- Banner de vista previa para usuarios no autenticados con CTA de registro
- Encabezado con ícono `CalendarDays`, título y descripción docente
- Botón "Nueva planificación" visible solo para usuarios autenticados

### Estado vacío
- Ícono `CalendarDays` grande
- Título: "Aún no tienes planificaciones mensuales"
- Descripción: invita a crear la primera
- CTA: `NewMonthlyPlanButton` con variante `empty-state` (botón grande)

### Cards de planificación
Cada card muestra:
- Asignatura (nombre destacado)
- Nivel/grado (si aplica)
- Objetivo general (truncado a 2 líneas)
- Mes formateado en español ("junio 2026")
- Semanas del mes
- Horas/semana (si aplica)
- Badge "Inclusivo" (si aplica)
- Modo IA (Ahorro / Estándar / Completo)
- Nombre del curso (si aplica)
- Fecha de creación
- Badge de estado con color semántico

Sin botón "Ver detalle" (no existe página de detalle todavía)

### Formulario
Campos disponibles:
- Asignatura (requerido)
- Nivel/Grado (opcional)
- Curso (selector, si el usuario tiene cursos)
- Mes de planificación (input type=month)
- Semanas del mes (botones 4 / 5, default 4)
- Clases/horas por semana (opcional, numérico 1–20)
- Objetivo general del mes (textarea con contador de caracteres)
- Estilo de trabajo (opcional)
- Enfoque inclusivo (checkbox)
- Modo de generación IA (botones Ahorro / Estándar / Completo, default Estándar)

---

## 4. Funciones usadas

| Función | Módulo |
|---------|--------|
| `getMonthlyPlans()` | `monthly-planning.ts` |
| `createMonthlyPlan(input)` | `monthly-planning.ts` |
| `getCourses()` | `courses.ts` |

---

## 5. Validaciones cliente

| Campo | Validación |
|-------|-----------|
| `subject` | No vacío (trim) |
| `month_year` | Requerido (input type=month, browser validation) |
| `hours_per_week` | Si viene, entre 1 y 20 |
| `general_objective` | `<= DATA_LIMITS.monthlyPlanningGeneralObjective` (1.500 caracteres) |

Errores del servidor: capturados de `result.error` y mostrados inline sobre el botón de submit.

---

## 6. Seguridad

- Página: server component; usuario obtenido con `getUser()`
- Acciones: `getMonthlyPlans` + `getMonthlyPlan` filtran por `user_id` en server
- Formulario: `useAuth()` en cliente; `AuthRequiredDialog` si no autenticado
- Sin service role, sin `getSession()`, sin `error.message` expuesto

---

## 7. Pendientes

- **IA y créditos**: No implementados. Se añaden en PROMPT 14.5+ cuando existan acciones IA del módulo.
- **Documento curricular**: PROMPT 14.4.
- **Página de detalle**: PROMPT 14.5+.
- **Generación de semanas**: PROMPT 14.5+.
- **Archivar / eliminar**: No expuesto todavía en cards (acciones existen en server, UI en etapa posterior).

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---------|---------|
| `npx eslint ... --max-warnings=0` | ✅ 0 errores, 0 warnings |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Compiled — ruta `/app/planificacion-mensual` visible como `ƒ` (dynamic) |

---

## 9. Seguridad general

- Production tocada: **NO**
- Supabase remoto tocado: **NO**
- Vercel Production tocada: **NO**
- Migraciones remotas ejecutadas: **NO**
- Secrets expuestos: **NO**
- Push realizado: **NO**

---

## 10. Próximo paso recomendado

**PROMPT 14.4** — Formulario de documento curricular: agregar el paso de "pegar documento" (`MonthlyPlanDocumentForm`) dentro del flujo de la planificación ya creada. Conectar `saveMonthlyPlanDocument` con UI. Sin IA todavía.
