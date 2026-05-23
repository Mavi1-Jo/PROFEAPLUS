# PROMPT 14.7A — Corrección economía de créditos materiales semanales

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Corregir la lógica de producto para que la generación de materiales de una semana funcione como un **paquete con cobro único**, en lugar de cobrar la operación completa `monthly_planning_generate_week_materials` por cada material individual.

---

## 2. Problema detectado

La implementación 14.7 (`generateMonthlyPlanWeekMaterial`, singular) llamaba a `runWithAiCredits` una vez por material seleccionado. Si el docente generaba Plan de clase + Guía + Evaluación + Lista de cotejo, pagaba 4 veces el costo de `monthly_planning_generate_week_materials` (4 × 1600 créditos en modo Estándar = 6.400 créditos). Esto rompía la matriz de créditos IA.

---

## 3. Decisión de producto

| Antes | Ahora |
|---|---|
| `generateMonthlyPlanWeekMaterial` — 1 tipo, 1 cobro | `generateMonthlyPlanWeekMaterials` — N tipos, **1 cobro** |
| Select único | Checkboxes multiples (toggle chips) |
| "Generar [tipo]" | "Generar paquete semanal" |
| Sin límite por modo | Límite por modo: Ahorro=2, Estándar=4, Completo=4 |

**Operación:** `monthly_planning_generate_week_materials` — sigue igual, se cobra una sola vez por paquete.

### Límites por modo

| Modo | Máx. materiales | Materiales por defecto |
|---|:---:|---|
| Ahorro | 2 | Plan de clase + Lista de cotejo |
| Estándar | 4 | Plan de clase + Guía + Evaluación + Lista de cotejo |
| Completo | 4 | Plan de clase + Guía + Evaluación + Lista de cotejo |

---

## 4. Cambios backend

### `generateMonthlyPlanWeekMaterials` (reemplaza a `generateMonthlyPlanWeekMaterial`)

**Firma:** `(weekId, { materialTypes: MonthlyPlanMaterialType[], creditMode? }) => Promise<ActionResult<{ materialIds: string[] }>>`

**Validaciones nuevas:**
- `materialTypes` sin duplicados (dedup con `Set`).
- Al menos 1 tipo seleccionado.
- Todos los tipos en la lista permitida (`ALLOWED_MATERIAL_TYPES`).
- Límite por modo: `MAX_MATERIALS_BY_MODE = { ahorro:2, standard:4, completo:4 }`.

**Prompt IA:**
- Instruye a la IA a devolver un array `materials` con exactamente los tipos solicitados.
- Cada item: `{ material_type, title, content_text }`.
- Instrucción específica por tipo (plan de clase, guía, evaluación, lista de cotejo).
- Sufijo de modo: ahorro (conciso), estándar (equilibrado), completo (detallado).

**Schema Gemini:**
```json
{ "materials": [ { "material_type": "...", "title": "...", "content_text": "..." } ] }
```

**Validación post-parse:**
- Verifica que todos los tipos solicitados estén en el array de respuesta.
- Si falta un tipo → throw controlado → refund.
- `limitText` en title (200 chars), `limitTextWithInfo` en content_text (10.000 chars).
- Si algún `content_text` vacío → throw controlado por tipo → refund.

**Insert bulk:**
```typescript
supabase.from("monthly_plan_materials").insert(rows).select("id")
```
Atómico: si falla un row, fallan todos → no queda estado parcial.

**Rollback:** igual que 14.7 — si cualquier throw ocurre dentro del try interno, restaura `originalStatus` en la semana y rethrow → `runWithAiCredits` hace refund.

**Retorno:** `{ ok: true, data: { materialIds: string[] } }`.

**Seguridad:**
- Doble filtro `eq("user_id", user.id)` en toda lectura/escritura.
- Sin service role, sin getSession().
- Outer catch usa `err.message` (OK: todos los throws internos son controlados; `runWithAiCredits` también user-friendly).
- Sin logging de contenido curricular.

---

## 5. Cambios UX

### `MonthlyPlanGenerateMaterialButton` (reescrito)

| Elemento | Cambio |
|---|---|
| Selector de tipo (Select) | Multi-selector con toggle chips (botones con icono Check) |
| "Tipo de material" | "Materiales a generar" + contador `N/límite` |
| Sin contexto de cobro | "Se cobrará una sola vez por el paquete semanal seleccionado." |
| Sin info de modo | Label del modo: "Ahorro: hasta 2 materiales por paquete", etc. |
| Botón "Generar [tipo]" | Botón "Generar paquete semanal" |
| Dialog "Generar material con IA" | Dialog "Generar paquete semanal" |
| Toast genérico | `"Paquete generado: N material(es) listo(s)"` |
| Sin límite por modo | Al cambiar modo → si selección excede límite nuevo → reset a defaults del modo |

**Comportamiento al cambiar modo:**
- Si la selección actual cabe en el nuevo límite → se mantiene.
- Si la selección actual excede el nuevo límite (ej.: 4 tipos → modo Ahorro) → reset a defaults del modo nuevo.

**Toggle chips:**
- Seleccionado: `bg-primary/10 text-primary` + checkmark en cuadrado relleno.
- Al límite: items no seleccionados aparecen `text-muted-foreground/40 cursor-not-allowed`.
- No se puede deseleccionar el último tipo (mínimo 1 siempre seleccionado).

---

## 6. Créditos IA

| Campo | Valor |
|---|---|
| Operation type | `monthly_planning_generate_week_materials` |
| Cobro por paquete | 1 sola vez, sin importar cuántos materiales (1–4) |
| Modo Ahorro (900 créditos) | Hasta 2 materiales, contenido conciso |
| Modo Estándar (1600 créditos) | Hasta 4 materiales, equilibrado |
| Modo Completo (2800 créditos) | Hasta 4 materiales, más detalle |
| Refund ante error | Sí — cualquier throw en `execute` provoca refund vía `runWithAiCredits` |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — `/app/planificacion-mensual/[id]` presente |

---

## 8. Seguridad

| Check | Resultado |
|---|---|
| Production tocada | No |
| Supabase remoto tocado | No |
| Vercel Production tocada | No |
| Migraciones remotas ejecutadas | No |
| Secrets expuestos | No |
| Push realizado | No |
| service_role | No |
| getSession() | No |
| error.message crudo en UI | No — outer catch usa err.message pero todos los throws son controlados |

---

## 9. Próximo paso recomendado

**PROMPT 14.8** — Visor y gestión de materiales: expandir card de material para ver contenido completo, botón de copiar texto, aprobar/archivar material, ajustar con IA.
