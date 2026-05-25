# PROMPT 15.8D — Fix click aviso sesión modal login

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `3475b56` (PROMPT 15.8C)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Corregir el click del aviso fixed de usuario sin sesión para que al presionar
"Iniciar sesión" se abra el modal de login existente, sin redirigir a `/login`.

---

## 2. Problema detectado

Al presionar "Iniciar sesión" en la píldora fixed, el modal de login no se abría.

---

## 3. Causa raíz

Dos factores de fragilidad combinados:

1. **`pointer-events-none` en el wrapper externo** — aunque `pointer-events-auto` en el inner div debería superarlo según el spec CSS, esta combinación es frágil en ciertos contextos de rendering (Next.js App Router, hydration, etc.).

2. **`max-w-[calc(100vw-1.5rem)]` sin `w-fit`** — el wrapper externo tenía un ancho casi-total-de-pantalla sin contenido real, creando un área invisible que podía interferir con la captura de eventos, incluso con `pointer-events-none`.

3. **`AuthModalTrigger` como intermediario innecesario** — introducía una capa extra de componente que, combinada con lo anterior, hacía el click poco confiable.

---

## 4. Cambio aplicado

**Archivo:** `src/components/auth/unauthenticated-session-notice.tsx`

| Campo | Antes | Después |
|---|---|---|
| Wrapper externo | `pointer-events-none max-w-[calc(100vw-1.5rem)]` | `w-fit` — exactamente el tamaño de la píldora, sin área invisible |
| Inner div | `pointer-events-auto` | Estándar (sin modificador) |
| Acción click | `<AuthModalTrigger mode="login">` | `<button onClick={() => openModal("login")}>` |
| Hook | Indirecto (vía `AuthModalTrigger`) | `useAuthModal()` directo en el componente |
| Hook position | N/A | Llamado antes del early return `if (isAuthenticated) return null` — correcto per React rules |

### Código final

```tsx
"use client";

import { ShieldCheck } from "lucide-react";
import { useAuthModal } from "./auth-modal-provider";

export function UnauthenticatedSessionNotice({ isAuthenticated }) {
  const { openModal } = useAuthModal(); // hook antes del early return ✅

  if (isAuthenticated) return null;

  return (
    <div className="fixed top-16 right-3 z-40 sm:top-4 sm:right-16 w-fit">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/85 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-md">
        <ShieldCheck ... />
        <span ...>Sin sesión iniciada / Sin sesión</span>
        <span ...>·</span>
        <button type="button" onClick={() => openModal("login")} ...>
          Iniciar sesión
        </button>
      </div>
    </div>
  );
}
```

---

## 5. Provider/modal auth

| Campo | Estado |
|---|---|
| `AuthModalProvider` montado en | `src/app/layout.tsx` (root layout) — envuelve TODA la app incluyendo `/app/*` |
| `useAuthModal()` disponible en `/app/*` | ✅ Sí |
| `AuthModal` renderizado por provider | ✅ Incluido en `AuthModalProvider` |
| Modal nuevo creado | ❌ No — reutiliza el existente |
| Redirige a `/login` | ❌ No |

---

## 6. Posición visual preservada

| Campo | Valor |
|---|---|
| `position` | `fixed` |
| Desktop (`sm+`) | `top-4 right-16 z-40` |
| Mobile | `top-16 right-3 z-40` |
| Ocupa espacio del layout | No — `fixed` + `w-fit` |
| Interfiere con modo oscuro | No — `z-40 < z-50`, posicionado a su izquierda |
| Área invisible que bloquea clicks | Ninguna — `w-fit` hace el wrapper exactamente del tamaño de la píldora |

---

## 7. QA sin sesión

| URL | Verificar |
|---|---|
| `/app` | Píldora fixed arriba a la derecha |
| `/app/planificacion-mensual` | Ídem |
| Clic "Iniciar sesión" | Abre `AuthModal` con `LoginForm` — sin redirección |
| Mobile | "Sin sesión · Iniciar sesión" — bajo header, no toca ModeToggle |
| Desktop | "Sin sesión iniciada · Iniciar sesión" — a la izquierda del ModeToggle |

---

## 8. QA con sesión

| Estado | Verificar |
|---|---|
| `isAuthenticated=true` | `return null` — píldora no aparece |
| Sidebar footer | "Cerrar Sesión" (`LogoutButton`) |
| Drawer mobile | "Cerrar Sesión" (`LogoutButton`) |
| CTAs en `/app/*` | No aparecen (todos en `{!user && ...}`) |

---

## 9. Seguridad

| Check | Resultado |
|---|---|
| `getSession()` | ❌ No ✅ |
| `createServiceClient` | ❌ No ✅ |
| `href="/login"` en aviso | ❌ No ✅ |
| Logs de user/session/email | ❌ No ✅ |
| Sistema auth nuevo | ❌ No — reutiliza `useAuthModal` existente |
| Producción tocada | ❌ No ✅ |

---

## 10. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 11. Próximo paso recomendado

QA visual en Preview: abrir `/app` en incógnito → clic "Iniciar sesión" en la píldora
→ verificar que se abre el modal de login. Luego iniciar sesión y verificar que la
píldora desaparece.
