# PROMPT 14.2A — Endurecimiento Actions Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Endurecer `src/app/actions/monthly-planning.ts` antes de comenzar la UI, eliminando riesgos multi-tenant y deuda técnica de validación de inputs.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| Input types exportados | ❌ Los 4 eran `type` privados | Exportar todos |
| `course_id` validado en create | ❌ Se insertaba sin verificar ownership | Añadir guard + query a `courses` |
| `course_id` validado en update | ❌ Se actualizaba sin verificar ownership | Añadir guard + query a `courses` |
| `course_id = ""` normalizado | ❌ Podría llegar como string vacío | Normalizar a `null` |
| `credit_mode` validado en runtime | ❌ Solo tipado en TS | Añadir `isValidCreditMode()` |
| `document_type` validado en runtime | ❌ Solo tipado en TS | Añadir `isValidDocumentType()` |
| `subject` vacío en update | ❌ `"".trim() === ""` pasaba sin error | Añadir check antes de build |
| Número real de funciones exportadas | 15 (no 16 como decía el reporte) | Corregir documentación |

---

## 3. Cambios realizados

### A. Input types exportados

```diff
- type CreateMonthlyPlanInput = { ... }
+ export type CreateMonthlyPlanInput = { ... }

- type UpdateMonthlyPlanInput = { ... }
+ export type UpdateMonthlyPlanInput = { ... }

- type SaveMonthlyPlanDocumentInput = { ... }
+ export type SaveMonthlyPlanDocumentInput = { ... }

- type UpdateMonthlyPlanWeekInput = { ... }
+ export type UpdateMonthlyPlanWeekInput = { ... }
```

### B. Ownership de `course_id`

Añadidas constantes de valores válidos y helpers:

```ts
const VALID_CREDIT_MODES: MonthlyPlanCreditMode[] = ["ahorro", "standard", "completo"];
const VALID_DOCUMENT_TYPES: MonthlyPlanDocumentType[] = [...];

function isValidCreditMode(value: unknown): value is MonthlyPlanCreditMode { ... }
function isValidDocumentType(value: unknown): value is MonthlyPlanDocumentType { ... }
```

En `createMonthlyPlan` y `updateMonthlyPlan`:

```ts
const courseId = input.course_id === "" ? null : (input.course_id ?? null);
if (courseId) {
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("user_id", user.id)
    .single();
  if (!course) return { ok: false, error: "Curso no encontrado o no autorizado." };
}
```

### C. Validación `credit_mode` en runtime

En `createMonthlyPlan` y `updateMonthlyPlan`:

```ts
if (input.credit_mode != null && !isValidCreditMode(input.credit_mode)) {
  return { ok: false, error: "Modo de generación inválido." };
}
```

### D. Validación `document_type` en runtime

En `saveMonthlyPlanDocument`:

```ts
if (input.document_type != null && !isValidDocumentType(input.document_type)) {
  return { ok: false, error: "Tipo de documento inválido." };
}
```

`null` / `undefined` siguen siendo permitidos (campo nullable en DB).

### E. `subject` vacío en update

En `updateMonthlyPlan`, antes de construir `updates`:

```ts
if (input.subject !== undefined && !input.subject.trim()) {
  return { ok: false, error: "La asignatura es obligatoria." };
}
```

### F. Corrección documentación

`PROMPT_14_2_MONTHLY_PLANNING_ACTIONS_REPORT.md`: corregido "16" → "15" funciones exportadas.

---

## 4. Seguridad multi-tenant

| Control | Estado post-ajuste |
|---------|-------------------|
| Ownership `course_id` en create | ✅ Query previa a `courses` con doble filtro `id + user_id` |
| Ownership `course_id` en update | ✅ Ídem |
| `course_id = ""` normalizado a null | ✅ |
| `credit_mode` validado en runtime | ✅ Lista cerrada + helper type guard |
| `document_type` validado en runtime | ✅ Lista cerrada + helper type guard, null permitido |
| `subject` vacío bloqueado en update | ✅ |
| Service role | ❌ No usado |
| Logs de contenido curricular | ❌ No se loggea contenido |
| `error.message` expuesto | ❌ No — mensajes genéricos controlados |

---

## 5. Validaciones

| Comando | Resultado |
|---------|---------|
| `npx eslint ... --max-warnings=0` | ✅ 0 errores, 0 warnings |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Compiled successfully |

---

## 6. Seguridad general

- Production tocada: **NO**
- Supabase remoto tocado: **NO**
- Vercel Production tocada: **NO**
- Migraciones remotas ejecutadas: **NO**
- Secrets expuestos: **NO** (grep limpio en src/)
- Push realizado: **NO**

---

## 7. Próximo paso recomendado

**PROMPT 14.3** — UI base: página `/app/planificacion-mensual/page.tsx` con lista de planificaciones y formulario de creación (paso 1: datos del plan). Sin IA todavía.
