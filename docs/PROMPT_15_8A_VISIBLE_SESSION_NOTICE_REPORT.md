# PROMPT 15.8A — Aviso visible de sesión y limpieza de CTAs

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `e254a45` (PROMPT 15.8 — login button)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Agregar un aviso visible e inmediato cuando el usuario navega `/app/*` sin sesión activa,
y verificar que no aparecen CTAs de login/signup dentro de la experiencia privada cuando
el usuario ya está autenticado.

---

## 2. Problema detectado

PROMPT 15.8 agregó "Iniciar sesión" en el footer del sidebar y del drawer móvil. Sin embargo,
el botón quedó en la parte inferior del menú lateral — no visible de inmediato al entrar a la app.
El usuario no detectaba con claridad si estaba o no autenticado al navegar.

---

## 3. Auditoría de CTAs

### CTAs en `/app/*` — estado antes de este PROMPT

| Archivo | CTA | Ya condicional `{!user}` |
|---|---|---|
| `app/page.tsx` | `AuthModalTrigger signup` "crees tu cuenta gratis" | ✅ Sí |
| `app/planificacion-mensual/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/preparacion-pruebas/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/cursos/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/estudiantes/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/evaluaciones/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/alertas/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/banco-preguntas/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/comunicaciones/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/informes/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/pendientes/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/reforzamiento/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/resumen-semanal/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/revision-pedagogica/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/recursos/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/documentos-institucionales/page.tsx` | `AuthModalTrigger signup` | ✅ Sí |
| `app/evaluaciones/resultados/page.tsx` | `AuthModalTrigger signup` | ✅ Sí |
| `app/evaluar/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `app/estilo/page.tsx` | `AuthModalTrigger signup` "Crea tu cuenta gratis" | ✅ Sí |
| `components/auth/public-app-empty-state.tsx` | Componente con signup + login modal | Definido, **no usado** en ninguna página |
| `components/courses/new-student-modal.tsx` | `AuthRequiredDialog` | Activado solo por acción del usuario |

**Resultado:** No se necesitaban correcciones de CTAs. Todos ya correctamente condicionales.

**Gap único:** No había aviso visible e inmediato en el layout global.

---

## 4. Implementación del aviso superior

### Componente creado

**Archivo:** `src/components/auth/unauthenticated-session-notice.tsx`

```tsx
export function UnauthenticatedSessionNotice({ isAuthenticated }) {
  if (isAuthenticated) return null;
  return (
    <div className="mb-4 rounded-xl border border-amber-200 ... px-4 py-3 flex ...">
      <ShieldAlert /> "Estás navegando sin sesión."
      <span className="hidden sm:inline">Inicia sesión para guardar...</span>
      <Link href="/login"><LogIn /> Iniciar sesión</Link>
    </div>
  );
}
```

- Si `isAuthenticated=true` → retorna `null`
- Si `isAuthenticated=false` → muestra aviso amber con botón `[→ Iniciar sesión]` → `/login`
- No usa Supabase, no usa getSession, no service role, no logs
- No bloquea contenido, no abre modal

### Integración en layout

**Archivo:** `src/app/app/layout.tsx`

```tsx
import { UnauthenticatedSessionNotice } from "@/components/auth/unauthenticated-session-notice";

// Dentro de <div className="flex-1 p-4 md:p-6">:
<UnauthenticatedSessionNotice isAuthenticated={!!adminAccess.email} />
{children}
```

`adminAccess.email` ya era calculado en el layout (sin cambios a la lógica de auth).
El mismo valor `!!adminAccess.email` ya se pasaba a `AppSidebar` y `MobileNavDrawer`.

---

## 5. Limpieza de CTAs cuando hay sesión

No fue necesaria ninguna modificación. Todos los CTAs de login/signup en `/app/*` ya
estaban correctamente dentro de `{!user && (...)}` — no aparecen cuando el usuario
está autenticado.

---

## 6. Mobile/desktop

| Zona | Sin sesión | Con sesión |
|---|---|---|
| `/app/*` desktop | Aviso amber en la parte superior del contenido | Invisible (`null`) |
| `/app/*` mobile | Aviso amber visible al inicio del contenido (bajo header) | Invisible (`null`) |
| Subtexto | Desktop: completo. Mobile: solo título ("Estás navegando sin sesión.") | N/A |
| Sidebar footer (PROMPT 15.8) | "Iniciar sesión" (link) | "Cerrar Sesión" |
| Mobile drawer footer (PROMPT 15.8) | "Iniciar sesión" (link) | "Cerrar Sesión" |

---

## 7. Seguridad

| Check | Resultado |
|---|---|
| `getSession()` en archivos modificados | ❌ No ✅ |
| `createServiceClient` en archivos modificados | ❌ No ✅ |
| Logs de user/session/email en archivos modificados | ❌ No ✅ |
| Secretos expuestos | ❌ No ✅ |
| Auth lógica nueva creada | ❌ No — reutiliza `!!adminAccess.email` existente |
| Producción tocada | ❌ No ✅ |

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 9. QA

### Sin sesión (incógnito)

| URL | Esperado |
|---|---|
| `/app` | Aviso amber inmediato arriba: "Estás navegando sin sesión. · [→ Iniciar sesión]" |
| `/app/planificacion-mensual` | Idem |
| `/app/preparacion-pruebas` | Idem |
| `/app/cursos` | Idem |
| Clic "Iniciar sesión" en aviso | Redirige a `/login` |
| Mobile (drawer) | Aviso visible al inicio del contenido |

### Con sesión

| URL | Esperado |
|---|---|
| `/app` | Sin aviso — `null` |
| `/app/*` | Sin aviso — ningún CTA de login/signup visible |
| Sidebar footer | "Cerrar Sesión" |
| Drawer footer | "Cerrar Sesión" |

---

## 10. Próximo paso recomendado

QA manual en Preview: abrir URLs en incógnito para verificar el aviso amber,
luego iniciar sesión con cuenta STAGING y verificar que desaparece.
