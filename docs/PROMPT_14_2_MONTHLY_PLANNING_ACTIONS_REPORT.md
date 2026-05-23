# PROMPT 14.2 — Monthly Planning Server Actions

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Crear la capa base de **server actions** para el módulo Planificación mensual. Sin UI, sin IA, sin créditos todavía.

**Archivo creado:** `src/app/actions/monthly-planning.ts`

> **Nota:** Input types fueron exportados y validaciones de runtime añadidas en PROMPT 14.2A (ver `docs/PROMPT_14_2A_MONTHLY_PLANNING_ACTIONS_HARDENING_REPORT.md`).

---

## 2. Tipos exportados

| Tipo | Descripción |
|------|-------------|
| `MonthlyPlanStatus` | `"draft" \| "map_proposed" \| "in_progress" \| "completed" \| "archived"` |
| `MonthlyPlanCreditMode` | `"ahorro" \| "standard" \| "completo"` |
| `MonthlyPlanDocumentType` | 6 valores del enum de la migración |
| `MonthlyPlanWeekStatus` | 7 valores del enum de la migración |
| `MonthlyPlanMaterialType` | 15 valores del enum de la migración |
| `ActionResult<T>` | `{ ok: true; data: T } \| { ok: false; error: string }` |
| `MonthlyPlan` | Refleja todas las columnas de `monthly_plans` + `courses` join |
| `MonthlyPlanDocument` | Refleja todas las columnas de `monthly_plan_documents` |
| `MonthlyPlanWeek` | Refleja todas las columnas de `monthly_plan_weeks` |
| `MonthlyPlanMaterial` | Refleja todas las columnas de `monthly_plan_materials` |

---

## 3. Funciones implementadas

### 3.1 `monthly_plans` — CRUD

| Función | Retorno | Descripción |
|---------|---------|-------------|
| `getMonthlyPlans(filters?)` | `MonthlyPlan[]` | Lista de planes (excluye `archived` por defecto) |
| `getMonthlyPlanById(id)` | `ActionResult<MonthlyPlan>` | Un plan por id, validando `user_id` |
| `createMonthlyPlan(input)` | `ActionResult<{ id: string }>` | Crea un plan con estado `draft` |
| `updateMonthlyPlan(id, input)` | `ActionResult<void>` | Actualiza campos admitidos |
| `archiveMonthlyPlan(id)` | `ActionResult<void>` | Establece `status = "archived"` |
| `deleteMonthlyPlan(id)` | `ActionResult<void>` | Elimina permanentemente |

### 3.2 `monthly_plan_documents`

| Función | Retorno | Descripción |
|---------|---------|-------------|
| `saveMonthlyPlanDocument(input)` | `ActionResult<{ id: string }>` | Inserta documento, verifica ownership del plan |
| `getMonthlyPlanDocuments(planId)` | `MonthlyPlanDocument[]` | Documentos de un plan (por `plan_id` + `user_id`) |
| `deleteMonthlyPlanDocument(id)` | `ActionResult<void>` | Elimina con doble filtro |

### 3.3 `monthly_plan_weeks`

| Función | Retorno | Descripción |
|---------|---------|-------------|
| `getMonthlyPlanWeeks(planId)` | `MonthlyPlanWeek[]` | Semanas ordenadas por `week_number ASC` |
| `updateMonthlyPlanWeek(id, input)` | `ActionResult<void>` | Actualiza contenidos, valida límites de texto |
| `approveMonthlyPlanWeek(id)` | `ActionResult<void>` | `status = "approved"`, rellena `approved_at` |
| `setMonthlyPlanWeekStatus(id, status)` | `ActionResult<void>` | Transición libre con timestamp en `approved_at`/`generated_at` según estado |

### 3.4 `monthly_plan_materials` (solo lectura)

| Función | Retorno | Descripción |
|---------|---------|-------------|
| `getMonthlyPlanMaterials(planId)` | `MonthlyPlanMaterial[]` | Todos los materiales de un plan (excluye `archived`) |
| `getMonthlyPlanWeekMaterials(weekId)` | `MonthlyPlanMaterial[]` | Materiales de una semana específica |

---

## 4. Seguridad

| Control | Implementado |
|---------|-------------|
| `getUser()` (no `getSession()`) | ✅ en todas las funciones |
| `.eq("user_id", user.id)` en lecturas | ✅ |
| Doble filtro `.eq("id", id).eq("user_id", user.id)` en updates/deletes | ✅ |
| Sin service role key | ✅ |
| Sin `error.message` expuesto al usuario | ✅ — mensajes genéricos controlados |
| Verificación de ownership en `saveMonthlyPlanDocument` | ✅ — consulta previa al plan |

---

## 5. Validaciones

| Campo | Validación |
|-------|-----------|
| `month_year` | Regex `^[0-9]{4}-(0[1-9]\|1[0-2])$` — solo meses 01–12 |
| `weeks_count` | Entre 1 y 5 |
| `hours_per_week` | Entre 1 y 20 (si no es null) |
| `general_objective` | `assertTextWithinLimit(_, DATA_LIMITS.monthlyPlanningGeneralObjective)` = 1.500 |
| `content_text` (documento) | `assertTextWithinLimit(_, DATA_LIMITS.monthlyPlanningDocumentText)` = 8.000 |
| Campos de semana | `DATA_LIMITS.monthlyPlanningWeekField` = 2.000 cada uno |
| `teacher_notes` | `DATA_LIMITS.monthlyPlanningTeacherNotes` = 2.000 |
| Estado de plan | Lista cerrada `VALID_PLAN_STATUSES` |
| Estado de semana | Lista cerrada `VALID_WEEK_STATUSES` |

---

## 6. Validaciones de calidad

| Comando | Resultado |
|---------|---------|
| `npx eslint ... --max-warnings=0` | ✅ 0 errores, 0 warnings |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Compiled successfully |

---

## 7. Seguridad (no tocado)

- Producción: **NO**
- Supabase remoto: **NO**
- Push: **NO**
- Secrets expuestos: **NO**

---

## 8. Próximo paso recomendado

**PROMPT 14.3** — UI base: página `/app/planificacion-mensual/page.tsx` con lista de planificaciones, botón "Nueva planificación", formulario de creación (paso 1: datos del plan). Sin IA todavía.
