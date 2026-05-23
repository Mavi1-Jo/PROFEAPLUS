# PROMPT 14.8 — Visor y gestión manual de materiales

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Permitir al docente gestionar cada material generado: ver su contenido completo, copiarlo al portapapeles, aprobarlo individualmente, y archivarlo. Sin IA nueva, sin créditos nuevos, sin exportaciones.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `approveMonthlyPlanMaterial` / `archiveMonthlyPlanMaterial` | ❌ No existían | Implementado `setMonthlyPlanMaterialStatus` |
| `getMonthlyPlanMaterials` filtraba `.neq("status","archived")` | ❌ Archivados desaparecían | Eliminado el filtro — archivados se muestran atenuados |
| `MonthlyPlanMaterialsList` era server component básico | ❌ Sin acciones | Refactorizado para usar `MonthlyPlanMaterialCard` |
| `MonthlyPlanMaterialCard` | ❌ No existía | Creado |
| `navigator.clipboard` | ❌ No implementado | Implementado en el card |

---

## 3. Server actions

### `setMonthlyPlanMaterialStatus`

**Firma:** `(materialId, status: "draft" | "approved" | "archived") => Promise<ActionResult<void>>`

**Flujo:**
1. `getUser()` — no service role.
2. Valida `status` contra `VALID_MATERIAL_STATUSES = ["draft", "approved", "archived"]`.
3. Lee material con doble filtro `eq("id", materialId).eq("user_id", user.id)` → verifica ownership.
4. Si no existe → `"Material no encontrado o no autorizado."`.
5. Aplica `update({ status })` con doble filtro.
6. `revalidatePath` en `/app/planificacion-mensual` y `/app/planificacion-mensual/${material.plan_id}`.

**Seguridad:**
- Sin service role. Sin `getSession()`.
- Doble filtro `id + user_id` en lectura y escritura.
- Error controlado — sin exposición de `error.message` técnico.
- No loggea contenido del material.

| Función | Propósito | Seguridad |
|---|---|---|
| `setMonthlyPlanMaterialStatus` | Aprobar o archivar material | Ownership pre-check, doble filtro, sin service_role |

---

## 4. UX implementada

### Ver completo

- Botón "Ver completo" / "Ocultar" (toggle expand/collapse inline).
- Cuando expandido: `content_text` con `whitespace-pre-wrap`, `max-h-80 overflow-y-auto`, fondo `bg-muted/20`.
- Cuando colapsado: preview de 160 chars + "…".

### Copiar texto

- Botón "Copiar texto" → `navigator.clipboard.writeText(material.content_text)`.
- Si éxito: `toast.success("Material copiado")`.
- Si falla: `toast.error("No pudimos copiar el material. Selecciónalo manualmente.")`.
- Sin servidor, sin créditos.

### Aprobar material

- Botón "Aprobar material" visible solo en estado `draft`.
- Llama `setMonthlyPlanMaterialStatus(id, "approved")`.
- Loading: "Aprobando..." con spinner.
- Al aprobar: badge cambia a "Aprobado" (verde), botón desaparece.
- Toast: `"Material aprobado"`.

### Archivar material

- Botón "Archivar" visible en estados `draft` y `approved` (no en `archived`).
- Llama `setMonthlyPlanMaterialStatus(id, "archived")`.
- Loading: "Archivando..." con spinner.
- Al archivar: badge "Archivado" (gris tenue), card con `opacity-60 border-dashed`.
- Toast: `"Material archivado"`.
- El material permanece en BD — no se elimina físicamente.

### Estados visuales

| Estado interno | Badge UI | Color | Card |
|---|---|---|---|
| `draft` | Borrador | `bg-gray-100 text-gray-600` | Normal |
| `approved` | Aprobado | `bg-green-100 text-green-700` | Normal |
| `archived` | Archivado | `bg-gray-100 text-gray-400` | `opacity-60 border-dashed` |

### Ordenamiento en lista

- Activos primero (`draft`, `approved`), archivados al final.
- Orden estable dentro de cada grupo (por `created_at` ascendente desde la query).

---

## 5. Componentes

### `MonthlyPlanMaterialCard` (nuevo)

`"use client"` — `useTransition` para aprobar/archivar, `useState` para expand/collapse.

Props: `{ material: MonthlyPlanMaterial }`

### `MonthlyPlanMaterialsList` (refactorizado)

- Ya no contiene lógica de renderizado de campos — delega a `MonthlyPlanMaterialCard`.
- Ordena activos primero, archivados al final.
- Sin "use client" — funciona en cualquier contexto.

### `getMonthlyPlanMaterials` (modificado)

- Eliminado `.neq("status", "archived")` — ahora devuelve todos los materiales incluyendo archivados.
- El card muestra archivados con visual atenuada.

---

## 6. Seguridad

- Sin service role en ninguna función nueva.
- Sin `getSession()`.
- Doble filtro `user_id` en toda lectura y escritura.
- Sin `error.message` técnico expuesto al usuario.
- Sin logging de contenido de materiales.
- IDs técnicos no visibles en UI.
- No se eliminan materiales físicamente.

---

## 7. Qué NO se implementó todavía

- **Ajuste con IA**: PROMPT 14.9+.
- **Exportación DOCX/PDF**: fuera de alcance.
- **Imágenes**: no aplica.
- **Presentaciones**: no aplica.
- **Edición avanzada de contenido**: PROMPT 14.9+.
- **Filtro/búsqueda de materiales**: posterior.
- **Paginación de materiales**: posterior.

---

## 8. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — `/app/planificacion-mensual/[id]` presente |

---

## 9. Próximo paso recomendado

**PROMPT 14.9** — Ajuste con IA: desde un material aprobado, el docente puede solicitar mejoras o adaptaciones específicas usando Créditos IA, generando una nueva versión del material.
