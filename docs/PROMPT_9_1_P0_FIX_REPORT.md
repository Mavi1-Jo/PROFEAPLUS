# PROFEA A+ — Reporte P0 Fixes (PROMPT 9.1)

**Versión:** post-PROMPT 9.1  
**Fecha:** 2026-05-07

---

## 1. Objetivo

Resolver los dos bugs P0 identificados en el audit de PROMPT 9:

1. **Billing mock data** — La página `/app/billing` mostraba datos ficticios (`mockCurrentPlan = "free"`, `mockUsage = 2`) a todos los usuarios sin distinción.
2. **H1 inconsistencias** — Dos páginas tenían H1 que no coincidían con el ítem de sidebar correspondiente.

---

## 2. Fix 1 — Billing: datos reales desde servidor

### Problema

`src/app/app/billing/page.tsx` era un Client Component (`"use client"`) con:

```typescript
const mockCurrentPlan: PlanType = "free";
const mockUsage = 2; // de 10
```

Todo usuario veía plan Free con 2/10 acciones usadas, sin importar su plan real ni su uso real.

### Solución

#### Archivo nuevo: `src/components/billing/upgrade-plan-button.tsx`

Client Component encapsulando:
- Estado de carga (`loading`)
- `AuthRequiredDialog` para usuarios no autenticados
- Fetch a `/api/payments/checkout`
- Toast feedback (reemplaza `alert()`)
- Botón deshabilitado si ya es el plan actual (muestra "Plan actual")

Props: `plan: "pro" | "premium"`, `currentPlan: PlanType`, `isAuthenticated: boolean`

#### Reescritura: `src/app/app/billing/page.tsx`

Convertido a Server Component (sin `"use client"`):

```typescript
const supabase = await createClient();
const { data: { user } } = await supabase.auth.getUser();

if (user) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("user_id", user.id)
    .single();
  currentPlan = (profile?.plan as PlanType) || "free";
  usage = await getMonthlyUsage(user.id);
}
```

- `currentPlan`: leído de `profiles.plan` (columna `user_id`)
- `usage`: calculado por `getMonthlyUsage(user.id)` (tabla `usage_events`, mes actual)
- `usagePercent`: clampeado a 100 para evitar barra desbordada
- `isAuthenticated`: derivado de `!!user`, sin hook en cliente
- Usuarios no autenticados: ven plan Free / 0 acciones, botones muestran `AuthRequiredDialog` al hacer clic

### Comportamiento por estado de autenticación

| Estado | Plan mostrado | Uso mostrado | Botón upgrade |
|--------|--------------|-------------|---------------|
| Autenticado | Real desde BD | Real desde `usage_events` | POST `/api/payments/checkout` |
| No autenticado | Free (default) | 0 | `AuthRequiredDialog` |
| Plan actual = plan del card | — | — | "Plan actual" (deshabilitado) |

---

## 3. Fix 2 — H1 inconsistencias

### Cursos

| Archivo | Antes | Después |
|---------|-------|---------|
| `src/app/app/cursos/page.tsx` | `Cursos y Alumnos` | `Mis cursos` |

Sidebar label: **Mis cursos** → ahora coincide.

### Reforzamiento

| Archivo | Antes | Después |
|---------|-------|---------|
| `src/app/app/reforzamiento/page.tsx` | `Reforzamiento` | `Apoyo a estudiantes` |

Sidebar label: **Apoyo a estudiantes** → ahora coincide.

---

## 4. Validaciones ejecutadas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ `/app/billing` presente como `ƒ` (dynamic) — 44 páginas OK |

---

## 5. Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `src/components/billing/upgrade-plan-button.tsx` | **NUEVO** — Client Component para botón de upgrade |
| `src/app/app/billing/page.tsx` | **REESCRITO** — Server Component con datos reales |
| `src/app/app/cursos/page.tsx` | H1: "Cursos y Alumnos" → "Mis cursos" |
| `src/app/app/reforzamiento/page.tsx` | H1: "Reforzamiento" → "Apoyo a estudiantes" |

---

## 6. Issues P0 resueltos

| Issue | Estado anterior | Estado actual |
|-------|----------------|---------------|
| Billing mock data | ❌ Hardcoded para todos | ✅ Real por usuario |
| H1 "Cursos y Alumnos" | ❌ No coincide con sidebar | ✅ "Mis cursos" |
| H1 "Reforzamiento" | ❌ No coincide con sidebar | ✅ "Apoyo a estudiantes" |
