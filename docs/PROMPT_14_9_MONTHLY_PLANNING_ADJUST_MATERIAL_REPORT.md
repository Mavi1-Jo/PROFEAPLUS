# PROMPT 14.9 — Ajuste con IA de materiales generados

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Permitir al docente solicitar una versión ajustada de un material existente usando Créditos IA. La IA genera una nueva versión sin reemplazar el original.

---

## 2. Operación IA agregada a catálogo

| Campo | Valor |
|---|---|
| `operation_type` | `monthly_planning_adjust_material` |
| `display_name` | Ajustar material generado |
| `module` | Planificación |
| `credits_min/max/estimate` | 150 / 600 / 300 |
| `has_ahorro_mode` | true (150 créditos) |
| `has_completo_mode` | true (600 créditos) |
| `model_tier` | standard |

Agregado en `supabase/migrations/20260523000000_monthly_planning.sql` dentro del bloque `INSERT ... ON CONFLICT DO UPDATE`.

---

## 3. Server action

### `adjustMonthlyPlanMaterial`

**Firma:** `(materialId: string, input: { instruction: string; creditMode?: MonthlyPlanCreditMode }) => Promise<ActionResult<{ materialId: string }>>`

**Flujo:**
1. `getUser()` — sin service role.
2. Valida `creditMode`.
3. Valida `instruction` (mín. 10, máx. 1500 chars).
4. Lee material con doble filtro `eq("id", materialId).eq("user_id", user.id)`.
5. Si `status === "archived"` → error "No se puede ajustar un material archivado."
6. Lee semana y plan para contexto (ownership check en ambos).
7. `runWithAiCredits` con `operationType: "monthly_planning_adjust_material"`.
8. Gemini call con schema `{ title: string, content_text: string }`.
9. Inserta nueva fila con mismo `week_id`, `plan_id`, `material_type`, `status: "draft"`, `adjustment_used: true`. **Original intacto.**
10. `revalidatePath` en lista y detalle del plan.
11. Retorna `{ materialId: string }` del nuevo material.

**Seguridad:**
- Sin service role. Sin `getSession()`.
- Doble filtro `id + user_id` en lectura de material, semana y plan.
- No loggea contenido del material.
- Mensajes de error controlados, sin `error.message` técnico expuesto.

---

## 4. Componente `MonthlyPlanAdjustMaterialForm`

**Archivo:** `src/components/monthly-planning/monthly-plan-adjust-material-form.tsx`  
**Tipo:** `"use client"` — `useState` + hooks de créditos IA

**Props:** `{ materialId: string, defaultMode: MonthlyPlanCreditMode, onClose: () => void }`

### UI

- Textarea de instrucción (3 rows, max 1500 chars).
- Contador de caracteres con semáforo de colores:
  - Normal: `text-muted-foreground`
  - >85% del límite: `text-amber-600`
  - >límite: `text-destructive`
- Texto aclaratorio: "Profe A+ creará una nueva versión del material. El original se mantendrá guardado."
- `AiCreditModeSelector`, `AiCreditEstimateBox` (`operationType="monthly_planning_adjust_material"`), `AiCreditConfirmationPreference`, `AiCreditConfirmationDialog`.
- Botón cerrar (X) en header del panel.
- Botón "Generar versión ajustada" deshabilitado si instrucción < 10 chars.
- Toast on success: `"Versión ajustada creada"`.
- Llama `onClose()` tras éxito.

---

## 5. Cambios en componentes existentes

### `MonthlyPlanMaterialCard`

- Nuevo prop: `planCreditMode: MonthlyPlanCreditMode`.
- Nuevo estado: `isAdjustOpen: boolean` (`useState(false)`).
- Nuevo import: `Wand2` (lucide), `MonthlyPlanAdjustMaterialForm`.
- Botón "Ajustar con IA" (variant `outline`, con icono `Wand2`) visible cuando `!isArchived`.
  - Toggle `isAdjustOpen` al hacer clic.
- Renderiza `<MonthlyPlanAdjustMaterialForm>` cuando `isAdjustOpen && !isArchived`.

### `MonthlyPlanMaterialsList`

- Nuevo prop: `planCreditMode: MonthlyPlanCreditMode`.
- Pasa `planCreditMode` a cada `MonthlyPlanMaterialCard`.

### `MonthlyPlanWeekCard`

- Pasa `planCreditMode={planCreditMode}` a `<MonthlyPlanMaterialsList>` (prop ya existía en el card).

---

## 6. Seguridad

- Sin service role en ninguna función nueva.
- Sin `getSession()`.
- Doble filtro `user_id` en toda lectura y escritura.
- Sin `error.message` técnico expuesto al usuario.
- Sin logging de contenido de materiales.
- Original nunca se modifica — siempre se inserta fila nueva con `adjustment_used: true`.

---

## 7. Qué NO se implementó todavía

- **Exportación DOCX/PDF**: fuera de alcance.
- **Imágenes**: no aplica.
- **Filtro/búsqueda de materiales**: posterior.
- **Paginación de materiales**: posterior.
- **Edición manual directa del contenido**: posterior.

---

## 8. Validaciones

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npm run build` | ✅ OK — `/app/planificacion-mensual/[id]` presente |

---

## 9. Próximo paso recomendado

**PROMPT 14.10** — Gestión avanzada del plan: vista de resumen del mes completo, filtros por estado de semana, marcado de semanas como "en uso" / "completadas" desde la vista del docente.
