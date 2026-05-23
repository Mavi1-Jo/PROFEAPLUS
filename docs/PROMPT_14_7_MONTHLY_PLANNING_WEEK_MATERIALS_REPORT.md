# PROMPT 14.7 — Generación de materiales por semana (Planificación mensual)

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Desde cada semana aprobada, el docente puede generar materiales pedagógicos usando Créditos IA. El estado de la semana avanza `approved → generating → generated`. Las semanas en estado `generated` permiten generar materiales adicionales.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `getMonthlyPlanMaterials` ya existía | ✅ | Sin cambios |
| `getMonthlyPlanWeekMaterials` ya existía | ✅ | Sin cambios |
| `MonthlyPlanMaterial` type completo | ✅ | Sin cambios |
| `generateMonthlyPlanWeekMaterial` | ❌ No existía | Implementado |
| `MonthlyPlanWeekCard` sin props de materiales | ❌ | Modificado |
| `MonthlyPlanWeeksMap` sin props de materiales | ❌ | Modificado |
| Page sin fetch de materiales | ❌ | Modificado |

---

## 3. Server action: `generateMonthlyPlanWeekMaterial`

**Firma:** `(weekId, { materialType, creditMode? }) => Promise<ActionResult<{ materialId }>>`

**Tipos de material soportados:** `week_plan`, `guide`, `test`, `teacher_checklist`

### Flujo

1. Auth → `getUser()`, doble filtro `eq("user_id", user.id)` en todas las consultas.
2. Valida `creditMode` y `materialType` contra lista permitida.
3. Lee semana con ownership: `id, status, plan_id, week_number, week_label, proposed_objectives, proposed_content, proposed_activities`.
4. **Status guards:**
   - `proposed` → error "Apruébala antes de generar materiales."
   - `generating` → error "Ya está generando materiales. Espera a que finalice."
   - Solo `approved` y `generated` permiten continuar.
5. Lee plan: `id, subject, level, general_objective, inclusive_focus, month_year`.
6. Lee documento más reciente (truncado a 3.000 chars, opcional — no bloquea si no existe).
7. Construye prompt con contexto pedagógico, datos de semana y sufijo de modo.
8. `runWithAiCredits` con `operationType: "monthly_planning_generate_week_materials"`.

### Dentro de `execute`

| Paso | Acción | Rollback si falla |
|---|---|---|
| 1 | Marca semana `generating` | — |
| 2 | Gemini `generateContent` con schema JSON `{ title, content_text }` | Rollback a `originalStatus` + rethrow |
| 3 | `JSON.parse` del output | Rollback a `originalStatus` + rethrow |
| 4 | Valida `content_text` no vacío | Rollback a `originalStatus` + rethrow |
| 5 | `INSERT` en `monthly_plan_materials` | Rollback a `originalStatus` + rethrow |
| 6 | Marca semana `generated` + `generated_at` | — |
| 7 | Avanza plan a `in_progress` (solo si era `draft`/`map_proposed`) | — |

**Rollback:** en cualquier error dentro del try interno, restaura `originalStatus` en la semana y rethrow → `runWithAiCredits` hace refund de créditos.

### Seguridad

- Ownership: `eq("user_id", user.id)` en toda escritura y lectura.
- Status guard pre-execute (lectura de BD antes de proceder).
- Sin service role, sin `getSession()`.
- Sin `error.message` técnico expuesto — todos los throws usan mensajes controlados.
- No se loggea contenido curricular.

---

## 4. Componentes nuevos

### `MonthlyPlanGenerateMaterialButton`

Sigue el patrón exacto de `MonthlyPlanAnalyzeButton`:
- Props: `weekId`, `defaultMode`
- Estado: `selectedMaterialType` (init `"week_plan"`), `selectedMode`, `estimateData`, `loading`, `confirmBeforeGenerate`, `confirmationOpen`, `pendingEstimate`, `authDialogOpen`
- Selector de tipo de material (4 opciones: Plan de clase, Guía, Evaluación, Lista de cotejo)
- `AiCreditModeSelector`, `AiCreditEstimateBox` (`operationType="monthly_planning_generate_week_materials"`), `AiCreditConfirmationPreference`, `AiCreditConfirmationDialog`
- `doGenerate()` → `generateMonthlyPlanWeekMaterial(weekId, { materialType, creditMode })`
- Toast: `toast.success("${typeLabel} generado con éxito")`
- Catch: `toast.error("No pudimos generar el material. Intenta nuevamente.")`

### `MonthlyPlanMaterialsList`

Componente servidor (sin `"use client"`):
- Props: `materials: MonthlyPlanMaterial[]`
- Empty state: "Aún no hay materiales generados para esta semana."
- Cada card: título (o tipo si sin título), badge de tipo con colores semánticos, preview de 160 chars del `content_text`, fecha.

---

## 5. Componentes modificados

### `MonthlyPlanWeekCard`

**Props nuevas:** `materials: MonthlyPlanMaterial[]`, `planCreditMode: MonthlyPlanCreditMode`

**Cambios:**
- Importa `MonthlyPlanGenerateMaterialButton`, `MonthlyPlanMaterialsList`.
- `LOCKED_NOTICE` ya no incluye `generated` (es estado activo con más generación posible).
- Nueva sección de materiales (entre vista de campos y footer):
  - `proposed`: aviso "Aprueba esta semana para poder generar materiales con IA."
  - `generating`: spinner "Generando materiales..."
  - `approved` / `generated`: `MonthlyPlanGenerateMaterialButton` + lista si `materials.length > 0`
- Footer: condición `(isApproved || lockedNotice || canApprove)` — no renderiza para `generated`.

### `MonthlyPlanWeeksMap`

**Props nuevas:** `materialsByWeekId: Record<string, MonthlyPlanMaterial[]>`, `planCreditMode: MonthlyPlanCreditMode`

Pasa `materials={materialsByWeekId[week.id] ?? []}` y `planCreditMode` a cada `MonthlyPlanWeekCard`.

### `[id]/page.tsx`

- Agrega `getMonthlyPlanMaterials(id)` al `Promise.all` (4to item).
- Construye `materialsByWeekId` con `reduce`.
- Pasa `materialsByWeekId` y `planCreditMode={plan.credit_mode}` a `MonthlyPlanWeeksMap`.

---

## 6. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — `/app/planificacion-mensual/[id]` presente |

---

## 6A. Corrección post-commit (PROMPT 14.7A)

La generación de materiales fue corregida en 14.7A para funcionar como **paquete semanal con cobro único**:
- `generateMonthlyPlanWeekMaterial` (singular, 1 cobro por material) → reemplazado por `generateMonthlyPlanWeekMaterials` (plural, 1 cobro por paquete).
- Selector único → multiselección con toggle chips y límites por modo.
- Ver `docs/PROMPT_14_7A_MONTHLY_PLANNING_WEEK_MATERIALS_CREDIT_ECONOMY_FIX_REPORT.md`.

---

## 7. Qué NO se implementó todavía

- **Visualización detallada de material**: solo preview de 160 chars; visor completo en PROMPT 14.8+.
- **Edición/ajuste de material generado**: PROMPT 14.8+.
- **Aprobar/archivar material**: acciones server existen (`setMonthlyPlanWeekStatus`), UI pendiente.
- **Generación de los otros 11 tipos de material**: el sistema soporta 4 tipos; extensible.
- **Tests / presentaciones / imágenes**: fuera de alcance.

---

## 8. Próximo paso recomendado

**PROMPT 14.8** — Visor y gestión de materiales: expandir card de material, botón de copiar/descargar, aprobar/archivar material, ajustar con IA.
