# PROMPT 14.10 — Seguimiento del plan mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Permitir al docente visualizar el avance de su planificación mensual, marcar semanas como "en uso" o "completadas", y filtrar el mapa de semanas por estado. Sin IA nueva, sin créditos nuevos, sin exportaciones.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `setMonthlyPlanWeekStatus` existente | ✅ Existe, pero muy abierta (acepta cualquier status válido sin validar transición ni hacer pre-check de ownership con revalidatePath de plan_id) | Crear `advanceMonthlyPlanWeekStatus` específica |
| `MonthlyPlanWeeksMap` era server component puro | ✅ Sin "use client" | Convertir a client component para filtro |
| Materiales no se mostraban en `in_use`/`completed` | ❌ `canGenerateMaterial = false` cubría toda la sección | Separar display de materiales del botón de generar |
| `LOCKED_NOTICE` marcaba `in_use`/`completed` como "solo lectura" | ❌ Confuso si se van a agregar botones de avance | Remover de `LOCKED_NOTICE`, mostrar estado explícito en footer |
| Página detalle sin resumen de avance | ❌ | Agregar `MonthlyPlanProgressSummary` |

---

## 3. Server actions

### `advanceMonthlyPlanWeekStatus`

**Firma:** `(weekId: string, targetStatus: "in_use" | "completed") => Promise<ActionResult<void>>`

**Flujo:**
1. `getUser()` — sin service role.
2. Valida que `targetStatus` sea exactamente `"in_use"` o `"completed"`.
3. Lee semana con doble filtro `eq("id", weekId).eq("user_id", user.id)`.
4. Si no existe → error controlado.
5. Valida transición con mapa `ALLOWED_TRANSITIONS`:
   - `generated → in_use` ✅
   - `in_use → completed` ✅
   - Cualquier otra combinación → error.
6. Aplica `update({ status: targetStatus })` con doble filtro.
7. `revalidatePath` en `/app/planificacion-mensual` **y** `/app/planificacion-mensual/${week.plan_id}`.

**Seguridad:**
- Sin service role. Sin `getSession()`.
- Doble filtro `id + user_id`.
- No expone `error.message` técnico.
- No loggea contenido curricular.
- Transiciones cerradas — no se puede saltar estados ni volver atrás desde UI.

| Función | Propósito | Seguridad |
|---|---|---|
| `advanceMonthlyPlanWeekStatus` | Avanzar semana: generated→in_use, in_use→completed | Ownership pre-check, transiciones validadas, sin service_role |

---

## 4. UX implementada

### Resumen de avance (`MonthlyPlanProgressSummary`)

- Aparece después del header, solo si hay semanas.
- Muestra 5 métricas en grid: Propuestas, Aprobadas, Con materiales, En uso, Completadas.
- Barra de progreso: porcentaje de semanas completadas (barra verde esmeralda).
- Texto dinámico según estado actual del mes.
- Métricas de materiales en pie: total generados + aprobados.
- Badge de porcentaje completado (solo si `completedCount > 0`).

**Textos docentes:**
- Completado: "¡Mes completado! Todas las semanas están finalizadas."
- En uso: "N semana(s) en uso. Marca cada semana como completada cuando termines de impartirla."
- Con materiales: "Tienes materiales listos. Cuando empieces a usar una semana en clases, márcala como 'En uso'."
- Inicial: "Aprueba las semanas propuestas para poder generar materiales con Profe A+."

### Acciones de estado (`MonthlyPlanWeekStatusActions`)

- Si `status === "generated"`: botón **"Marcar en uso"** (variant `default`, icono `Play`).
- Si `status === "in_use"`: botón **"Marcar como completada"** (variant `outline`, icono `CheckCircle2`).
- Loading state: "Marcando..." / "Completando..." con spinner.
- Toast success: "Semana marcada como en uso" / "Semana marcada como completada".
- `router.refresh()` tras éxito.
- Errores: toast controlado, sin exposición técnica.

### Corrección: materiales en `in_use`/`completed`

- Antes: materiales no se mostraban en estos estados.
- Ahora: `showMaterials = !["proposed", "generating", "archived"].includes(status) && materials.length > 0`.
- Los materiales son visibles y accionables en todos los estados activos.

### Footer del card

- Removido "solo lectura" para `in_use` y `completed` de `LOCKED_NOTICE` (texto confuso si hay botones de acción).
- `completed`: muestra "Semana completada" en verde.
- `generated`: footer visible por primera vez (antes no aparecía).
- Condición footer: `isApproved || lockedNotice || canApprove || showStatusActions`.

### Filtro por estado (`MonthlyPlanWeeksMap` refactorizado)

- Convertido a `"use client"` con `useState("all")`.
- Botones de filtro visibles solo si hay **más de 2 opciones distintas** (1 estado + "Todas").
- Filtra: Todas / Propuestas / Aprobadas / Generadas / En uso / Completadas / Archivadas.
- Solo muestra botones para estados con al menos 1 semana.
- Contador por estado entre paréntesis.
- Estado vacío al filtrar: "No hay semanas en este estado."

---

## 5. Métricas de avance

| Métrica | Cálculo |
|---|---|
| `completionPercent` | `round(completedCount / totalWeeks * 100)` |
| `progressPercent` | `round((completedCount + inUseCount) / totalWeeks * 100)` |
| `totalWeeks` | Semanas sin `archived` |
| `activeMaterials` | Materiales con `status !== "archived"` |

---

## 6. Filtro por estado

- Implementado dentro de `MonthlyPlanWeeksMap` como filtro client-side.
- Sin query params (futura mejora posible).
- Sin nueva ruta ni API call.
- Solo visible cuando hay más de 1 estado distinto entre las semanas.

---

## 7. Seguridad

- Sin service role en ninguna función nueva.
- Sin `getSession()`.
- Doble filtro `user_id` en `advanceMonthlyPlanWeekStatus`.
- Transiciones validadas: mapa cerrado `ALLOWED_TRANSITIONS`.
- Sin `error.message` técnico expuesto.
- Sin logging de contenido curricular.
- IDs técnicos no visibles en UI.

---

## 8. Qué NO se implementó todavía

- **IA nueva:** No aplica en este prompt.
- **Créditos nuevos:** No aplica.
- **Exportaciones:** PROMPT 14.11+.
- **Imágenes:** No aplica.
- **Reordenamiento avanzado de semanas:** Posterior.
- **Retroceso de estado (completed → in_use):** Excluido deliberadamente para evitar confusión.
- **Query params para filtro de estado:** Posterior.
- **Paginación de materiales:** Posterior.

---

## 9. Validaciones

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npm run build` | ✅ OK — 49 páginas generadas, `/app/planificacion-mensual/[id]` presente |

---

## 10. Próximo paso recomendado

**PROMPT 14.11** — Exportación de materiales: generar DOCX o PDF de un material aprobado para que el docente lo descargue directamente.
