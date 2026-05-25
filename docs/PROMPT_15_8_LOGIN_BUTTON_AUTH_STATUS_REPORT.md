# PROMPT 15.8 — Botón Iniciar sesión según estado auth

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `3ea7050` (PROMPT 15.7B — docs)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Agregar un botón visible **"Iniciar sesión"** cuando el usuario NO está autenticado,
en todas las zonas de navegación relevantes de Profe A+. El botón debe desaparecer
cuando el usuario SÍ está autenticado.

---

## 2. Auditoría de navegación

### Header/Navbar público — `/conoce-profea`

| Campo | Valor |
|---|---|
| Archivo | `src/app/conoce-profea/page.tsx` |
| Tipo | Server Component (página) |
| Navbar | Inline en el JSX, fixed top |
| "Iniciar sesión" (desktop) | ✅ Ya existía con `AuthModalTrigger mode="login"` |
| "Iniciar sesión" (mobile) | ❌ Oculto con `hidden sm:block` — **gap identificado** |
| "Probar gratis" | ✅ Visible siempre |

### Layout privado — `/app/*`

| Campo | Valor |
|---|---|
| Archivo | `src/app/app/layout.tsx` |
| Tipo | Server Component (async) |
| Auth check | `!!adminAccess.email` — usa `getCurrentAdminAccess()` que llama a `getUser()` |
| `isAuthenticated` prop | Pasada a `AppSidebar` y `MobileNavDrawer` |

### AppSidebar (desktop)

| Campo | Valor |
|---|---|
| Archivo | `src/components/app-sidebar.tsx` |
| Tipo | Client Component (`"use client"`) |
| `isAuthenticated` prop | ✅ Ya recibida |
| `LogoutButton` antes | Siempre visible — **gap identificado** |

### MobileNavDrawer (mobile)

| Campo | Valor |
|---|---|
| Archivo | `src/components/mobile-nav-drawer.tsx` |
| Tipo | Client Component (`"use client"`) |
| `isAuthenticated` prop | ✅ Ya recibida |
| `LogoutButton` antes | Siempre visible — **gap identificado** |

### useAuth / AuthContext

No existe hook `useAuth` global. La auth se maneja:
- Server: `getCurrentAdminAccess()` → `getUser()` → props `isAuthenticated`
- Client (landing): `useAuthModal()` context para abrir modales

### Sistema de auth existente

| Componente | Descripción |
|---|---|
| `AuthModalProvider` | Provider global en root layout |
| `AuthModalTrigger` | Abre modal de login/signup |
| `AuthModal` | Dialog con `LoginForm` / `SignupForm` |
| `LogoutButton` | Llama a `signout()` → redirige a `/login` |

---

## 3. Implementación

| Archivo | Cambio |
|---|---|
| `src/components/app-sidebar.tsx` | Importar `LogIn`. Footer: si `!isAuthenticated` → `<Link href="/login">Iniciar sesión</Link>` en lugar de `<LogoutButton />` |
| `src/components/mobile-nav-drawer.tsx` | Mismo patrón — `LogIn` importado, footer condicional, `onClick={() => setOpen(false)}` |
| `src/app/conoce-profea/page.tsx` | Cambiar `hidden sm:block` → `text-xs sm:text-sm` en `AuthModalTrigger mode="login"` — visible en mobile |

### Estilo botón login en sidebar/drawer

```tsx
<Link
  href="/login"
  className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-primary border border-primary/20 hover:bg-primary/5 transition-colors w-full"
>
  <LogIn className="w-3.5 h-3.5 shrink-0" />
  <span>Iniciar sesión</span>
</Link>
```

Coherente visualmente con el footer del sidebar (mismas clases base que los links existentes),
con borde sutil para que se distinga de los ítems de navegación.

---

## 4. Rutas cubiertas

| Ruta | Cobertura |
|---|---|
| `/conoce-profea` (desktop) | ✅ Ya existía — sin cambios |
| `/conoce-profea` (mobile) | ✅ Ahora visible — antes oculto |
| `/app/*` (desktop) | ✅ Sidebar footer — nuevo |
| `/app/*` (mobile) | ✅ MobileNavDrawer footer — nuevo |
| `/login`, `/signup`, etc. | ✅ No aplica — estas rutas no usan AppSidebar ni MobileNavDrawer |

---

## 5. Comportamiento sin sesión

- **`/app/*` desktop**: Sidebar muestra `[→ Iniciar sesión]` en el footer en lugar de "Cerrar Sesión"
- **`/app/*` mobile**: Drawer muestra `[→ Iniciar sesión]` en el footer (cierra el drawer al hacer clic)
- **`/conoce-profea` mobile**: Navbar muestra "Iniciar sesión" como texto compact (`text-xs`) junto a "Probar gratis"
- El botón lleva directamente a `/login`

---

## 6. Comportamiento con sesión

- **`AppSidebar`**: Muestra `LogoutButton` ("Cerrar Sesión") — sin cambios respecto al comportamiento original
- **`MobileNavDrawer`**: Idem
- **`/conoce-profea`**: `AuthModalTrigger` abre modal (el modal tiene lógica propia de redirección post-login)
- El botón "Iniciar sesión" no aparece en ninguna zona

---

## 7. Mobile/desktop

| Zona | Desktop | Mobile |
|---|---|---|
| `/conoce-profea` navbar | ✅ "Iniciar sesión" (modal) | ✅ "Iniciar sesión" (modal, `text-xs`) |
| `/app/*` sidebar | ✅ "Iniciar sesión" (link `/login`) | N/A — usa MobileNavDrawer |
| `/app/*` drawer | N/A — usa AppSidebar | ✅ "Iniciar sesión" (link `/login`, cierra drawer) |

---

## 8. Seguridad

| Check | Resultado |
|---|---|
| `getSession()` en archivos modificados | ❌ No ✅ |
| `createServiceClient` en archivos modificados | ❌ No ✅ |
| Logs de user/session/email en archivos modificados | ❌ No ✅ |
| Secretos expuestos | ❌ No ✅ |
| Auth lógica nueva creada | ❌ No — reutiliza `isAuthenticated` prop existente |
| Rutas auth cambiadas | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 10. QA

### Sin sesión (incógnito)

| URL | Esperado |
|---|---|
| `/app/planificacion-mensual` (desktop) | Sidebar footer: "Iniciar sesión" visible |
| `/app/planificacion-mensual` (mobile) | Drawer footer: "Iniciar sesión" visible |
| `/app/preparacion-pruebas` (desktop) | Sidebar footer: "Iniciar sesión" visible |
| `/conoce-profea` (mobile) | Navbar: "Iniciar sesión" visible junto a "Probar gratis" |
| Clic en "Iniciar sesión" (sidebar/drawer) | Redirige a `/login` |
| Clic en "Iniciar sesión" (`/conoce-profea`) | Abre modal de login |

### Con sesión

| URL | Esperado |
|---|---|
| `/app/*` desktop | Sidebar footer: "Cerrar Sesión" — sin botón "Iniciar sesión" |
| `/app/*` mobile | Drawer footer: "Cerrar Sesión" — sin botón "Iniciar sesión" |
| Sidebar/drawer nav | Sin cambios |

### Rutas auth

| URL | Esperado |
|---|---|
| `/login` | No usa AppSidebar/Drawer — sin duplicados |
| `/signup` | Idem |
| `/forgot-password` | Idem |

---

## 11. Próximo paso recomendado

QA manual en la Preview: abrir las URLs en incógnito, verificar que el botón
"Iniciar sesión" aparece en desktop y mobile, que lleva a `/login`, y que
desaparece al estar autenticado.
