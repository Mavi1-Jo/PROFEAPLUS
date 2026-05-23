# PROMPT 14.4 — Documento curricular Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Crear la pantalla de detalle `/app/planificacion-mensual/[id]` y permitir al docente pegar y guardar el documento curricular (temario, OA, pauta UTP, etc.) asociado a la planificación.

---

## 2. Archivos creados/modificados

| Archivo | Propósito |
|---|---|
| `src/app/app/planificacion-mensual/[id]/page.tsx` | **CREADO** — Página server component de detalle; fetch paralelo plan + documentos; error controlado si no existe |
| `src/components/monthly-planning/monthly-plan-detail-header.tsx` | **CREADO** — Resumen visual del plan: asignatura, nivel, mes, semanas, estado, modo IA, objetivo |
| `src/components/monthly-planning/monthly-plan-document-form.tsx` | **CREADO** — Formulario cliente con `useTransition`; campos nombre, tipo, contenido; validación cliente + servidor |
| `src/components/monthly-planning/monthly-plan-documents-list.tsx` | **CREADO** — Lista de documentos guardados con preview de 160 caracteres y metadatos |
| `src/components/monthly-planning/monthly-plan-list.tsx` | **MODIFICADO** — Agrega link "Abrir planificación" con `next/link` en cada card |

---

## 3. UX implementada

### Página detalle
- Link "Volver a Planificación mensual" con `ArrowLeft`
- Fetch paralelo de plan y documentos en el server component
- Si plan no existe / no autorizado → mensaje controlado (no `notFound()` que revela existencia)

### Header/resumen
- Asignatura prominente + nivel/grado
- Badge de estado con colores semánticos
- Chips: mes formateado en español, semanas, horas/semana, enfoque inclusivo, modo IA, curso
- Objetivo general con borde izquierdo destacado

### Formulario documento
- Nombre del documento (requerido)
- Tipo (selector: OA / Temario / Pauta UTP / Planificación institucional / Programa / Otro)
- Textarea con placeholder docente claro
- Contador de caracteres con color semántico (normal → ámbar → rojo cuando supera límite)
- Botón deshabilitado si supera el límite
- Limpia el formulario y llama `router.refresh()` tras éxito
- Toast de éxito / error inline

### Lista de documentos
- Estado vacío con ícono y texto orientador
- Cada card: nombre, badge de tipo con color, badge "Guardado", fecha, cantidad de caracteres, preview de 160 chars
- Nota visible cuando el documento está truncado en la vista

### Link desde lista principal
- Cada card en `/app/planificacion-mensual` tiene link "Abrir planificación →" con `next/link` y `ChevronRight`

---

## 4. Funciones conectadas

| Función | Uso |
|---|---|
| `getMonthlyPlanById(id)` | Página detalle — obtener plan del usuario actual |
| `getMonthlyPlanDocuments(id)` | Página detalle — obtener documentos del plan |
| `saveMonthlyPlanDocument(input)` | Formulario — guardar documento pegado |

---

## 5. Validaciones

| Campo | Validación cliente |
|-------|-------------------|
| `document_name` | Requerido (no vacío tras trim) |
| `content_text` | Requerido (no vacío tras trim) |
| `content_text` | `<= DATA_LIMITS.monthlyPlanningDocumentText` (8.000 chars) — contador visual + botón deshabilitado |
| `document_type` | Selector cerrado — solo valores válidos |

Errores del servidor: capturados de `result.error` y mostrados inline.

---

## 6. Seguridad

- `getMonthlyPlanById` filtra por `user_id` en el server → no puede acceder a plan ajeno
- `getMonthlyPlanDocuments` filtra por `plan_id + user_id` → no puede ver docs ajenos
- `saveMonthlyPlanDocument` verifica ownership del plan antes de insertar
- Sin service role, sin `getSession()`, sin `error.message` expuesto al usuario
- IDs no mostrados en UI

---

## 7. Qué NO se implementó todavía

- **IA**: ninguna generación — PROMPT 14.5+
- **Créditos**: ningún check — PROMPT 14.5+
- **Análisis automático del documento**: PROMPT 14.5+
- **Generación de semanas**: PROMPT 14.5+
- **Upload PDF/DOCX**: diseño contempla `file_url`, pero MVP es solo texto pegado
- **Editar / eliminar documentos**: acciones server existen, UI en etapa posterior
- **Editar datos del plan**: se puede hacer desde el detalle más adelante

---

## 8. Próximo paso recomendado

**PROMPT 14.5** — Integración IA paso 1: análisis del documento guardado y propuesta del mapa de semanas (`monthly_planning_analyze_document`). Conectar server action con créditos IA. Mostrar resultado del análisis como borrador de semanas.
