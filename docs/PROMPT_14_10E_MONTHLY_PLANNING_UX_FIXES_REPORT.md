# PROMPT 14.10E — UX: documento opcional, proponer sin doc, wizard público y auth gate

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Corregir cinco problemas reportados tras el QA de PROMPT 14.10D:

1. **Documento base bloqueante:** El botón "Proponer mapa" estaba deshabilitado si no había documento. El documento debe ser opcional.
2. **Error al presionar "Proponer mapa":** Cuando había documento, la action devolvía error al no encontrar el doc o por restricciones internas. Ahora usa fallback con datos del plan.
3. **IA sin documento:** `analyzeMonthlyPlanDocument` ahora genera el mapa usando los datos del plan si no hay documento.
4. **Módulo no visible sin sesión:** El wizard ahora es público (visible sin sesión). La autenticación se pide solo al intentar crear.
5. **Auth gate para acciones:** Sin sesión, el wizard muestra `AuthRequiredDialog` en lugar de fallar silenciosamente.

---

## 2. Cambios implementados

### 2.1 `src/app/actions/monthly-planning.ts` — `analyzeMonthlyPlanDocument`

| Cambio | Detalle |
|---|---|
| Plan select | Añadidos `hours_per_week` y `teaching_style` al `.select()` (antes solo tenía los 7 campos base) |
| Documento requerido eliminado | Removido el hard-block `if (!doc \|\| !doc.content_text?.trim()) return { ok: false, error: "..." }` |
| docBlock con tres casos | `docText && !docIsShort` → bloque completo con instrucción "basa en el documento"; `docText && docIsShort` → trata como pista temática; `!docText` → fallback sin doc con datos del plan |
| hoursInfo y styleInfo | Añadidos al prompt cuando el plan tiene esos campos (son opcionales) |
| Prompt actualizado | Incluye `hoursInfo`, `styleInfo`, y `docBlock` según caso |
| Validación mínima | Solo se requiere `plan.subject` — ya cubierto por el ownership check previo |

**Tres casos del docBlock:**
- **Documento completo (≥80 chars):** "Propón basándose en el documento entregado; no inventes contenidos ajenos."
- **Documento corto (<80 chars):** "Usa la referencia como pista temática junto con los datos del plan."
- **Sin documento:** "Construye la propuesta usando los datos del plan. Propón una progresión didáctica lógica."

### 2.2 `src/components/monthly-planning/monthly-plan-analyze-button.tsx`

| Cambio | Detalle |
|---|---|
| Removido early return `!hasDocuments` | Antes reemplazaba el botón con un bloque informativo. Ahora muestra el botón siempre. |
| Texto dinámico según `hasDocuments` | Descripción y texto del dialog de confirmación varían según si hay documento |
| Dialog description | Con documento: "analizará el documento base". Sin documento: "usará los datos del plan... agrega un documento para una propuesta más precisa" |

### 2.3 `src/app/app/planificacion-mensual/[id]/page.tsx`

| Cambio | Detalle |
|---|---|
| Orden de secciones | **Antes:** Documento base → Mapa mensual. **Ahora:** Mapa mensual → Documento base (opcional) |
| Título sección doc | "Documento base" → "Documento base (opcional)" |
| Descripción sección mapa | Actualizada para reflejar que el doc es opcional |
| Fallback `MonthlyPlanWeeksMap` | Antes solo se mostraba si `weeks.length === 0 && documents.length > 0`. Ahora se muestra siempre que `weeks.length === 0`. |

### 2.4 `src/app/app/planificacion-mensual/page.tsx`

| Cambio | Detalle |
|---|---|
| Wizard público | Removido `{user && }` guard. El wizard ahora se renderiza siempre. |
| Cursos | Cuando `user` es null, `courses` ya era `[]` por el ternario existente — no hubo que cambiar nada. |
| Banner informativo | Se mantiene para usuarios sin sesión. |
| Plans section | Sigue protegida con `{user && }` — datos privados. |

### 2.5 `src/components/monthly-planning/monthly-plan-wizard.tsx`

| Cambio | Detalle |
|---|---|
| Imports añadidos | `useAuth` de `@/hooks/use-auth`, `AuthRequiredDialog` de `@/components/auth/auth-required-dialog` |
| `useAuth` hook | Proporciona `isAuthenticated` e `isLoading` para el check de auth |
| `authDialogOpen` state | Controla apertura del `AuthRequiredDialog` |
| `requireAuth()` | Misma función que en `MonthlyPlanAnalyzeButton` — si `isLoading` → toast; si `!isAuthenticated` → abre dialog |
| Gateo en `handleNextStep` | Auth check antes de avanzar al paso 2 |
| Gateo en `handleSubmit` | Auth check antes de llamar a la action — defensa en profundidad |
| `AuthRequiredDialog` renderizado | Antes del `<div id="monthly-plan-wizard">`, en fragment |

---

## 3. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ Compiled successfully — todas las rutas dinámicas generadas |

---

## 4. Seguridad

| Check | Resultado |
|---|---|
| Supabase producción tocada | ❌ No |
| Vercel Production tocada | ❌ No |
| Migraciones remotas ejecutadas | ❌ No |
| Secrets expuestos | ❌ No |
| Push realizado | ❌ No |
| `service_role` en código nuevo | ❌ Ninguno |
| `getSession()` en código nuevo | ❌ Ninguno |
| `error.message` crudo expuesto | ❌ No |
| Datos sensibles logueados | ❌ No |
| Auth en `analyzeMonthlyPlanDocument` | ✅ Primer check sigue siendo `if (!user) return { ok: false, error: "No autenticado" }` |
| Auth gate en wizard | ✅ Client-side UX (`AuthRequiredDialog`), server-side lo bloquea igual si llega la llamada |

---

## 5. Qué NO se implementó

- Exportación de planificación — fuera de alcance
- Descuento por lote en generación multi-semana — fuera de alcance
- Nueva operación de catálogo — fuera de alcance

---

## 6. Próximo paso recomendado

**QA manual interactivo en Preview/STAGING:**

1. Sin sesión: navegar a `/app/planificacion-mensual` — verificar que el wizard es visible. Completar paso 1 y hacer clic en "Siguiente" — debe aparecer `AuthRequiredDialog`.
2. Con sesión, sin documento: crear planificación → ir a detalle → hacer clic en "Proponer mapa de semanas" sin haber agregado documento → debe funcionar y generar semanas usando datos del plan.
3. Con sesión, con documento: el flujo anterior sigue funcionando normalmente.
4. Verificar orden de secciones en detalle: Mapa mensual primero, Documento base (opcional) segundo.

Si QA manual pasa: ejecutar `PROMPT PROD-STAGING-GATE` para promover a producción.
