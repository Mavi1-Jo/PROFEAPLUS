# PROMPT 15.8C — Aviso de sesión como overlay fijo

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `0fa937a` (PROMPT 15.8B)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Convertir el aviso de usuario sin sesión en un overlay `fixed` para que no consuma
espacio del layout ni empuje el contenido hacia abajo. Debe quedar arriba a la derecha,
a la izquierda del botón de modo oscuro en desktop y bajo el header en mobile.

---

## 2. Problema visual detectado

El aviso de PROMPT 15.8B tenía:
```
<div className="mb-3 flex justify-end">
```
Esto lo mantenía dentro del flujo normal del layout, consumiendo `mb-3` (12px) de espacio
vertical antes del contenido de cada página, y aparecía interferido por el `ModeToggle`
(`absolute top-4 right-4 z-50`) que flota sobre él desde el root layout.

---

## 3. Cambio aplicado

**Archivo modificado:** `src/components/auth/unauthenticated-session-notice.tsx`

| Campo | Antes | Después |
|---|---|---|
| Posición | `mb-3 flex justify-end` (flujo) | `fixed top-16 right-3 sm:top-4 sm:right-16` (overlay) |
| Espacio layout | Consumía `mb-3` | No consume espacio — `fixed` |
| pointer-events | Solo wrapper | `pointer-events-none` en outer, `pointer-events-auto` en píldora |
| Sombra | Ninguna | `shadow-sm` |
| Blur | `backdrop-blur-sm` | `backdrop-blur-md` |
| Fondo | `bg-background/80` | `bg-background/85` |
| Overflow mobile | Sin protección | `max-w-[calc(100vw-1.5rem)]` |

---

## 4. Posición final

| Campo | Valor |
|---|---|
| `position` | `fixed` |
| Desktop (`sm+`) | `top-4` (16px) `right-16` (64px) — a la izquierda del `ModeToggle` (`w-9` en `right-4`) |
| Mobile | `top-16` (64px) `right-3` (12px) — justo bajo el header mobile (`h-14` = 56px) |
| `z-index` | `z-40` — por debajo del `ModeToggle` (`z-50`) y modales |
| Ocupa espacio de layout | No — `fixed` saca el elemento del flujo |
| Interfiere con modo oscuro | No — `z-40 < z-50`, posicionado a la izquierda |

### Por qué `right-16` en desktop

- `ModeToggle`: `w-9` (36px) en `right-4` (16px) → borde izquierdo del toggle a 52px del right edge
- Aviso en `right-16` (64px) → borde derecho del aviso a 64px del right edge — 12px de separación ✅

### Por qué `top-16` en mobile

- Header mobile: `h-14` = 56px de alto
- `top-16` = 64px → 8px por debajo del header ✅
- `ModeToggle` en `top-4` = 16px — el aviso está 48px más abajo, sin solapamiento ✅

---

## 5. Modal de login

Se mantiene `AuthModalTrigger mode="login"`. Al presionar "Iniciar sesión" se abre el
`AuthModal` con `LoginForm`. No hay redirección a `/login`. No se crea modal nuevo.

---

## 6. QA desktop/mobile

### Sin sesión (incógnito) — pendiente de validar en Preview

| URL | Verificar |
|---|---|
| `/app` | Píldora aparece arriba a la derecha, no empuja contenido |
| `/app/planificacion-mensual` | Ídem |
| `/app/preparacion-pruebas` | Ídem |
| Desktop | "Sin sesión iniciada · Iniciar sesión" — no toca ModeToggle |
| Mobile | "Sin sesión · Iniciar sesión" — bajo el header, no toca ModeToggle ni menú |
| Clic "Iniciar sesión" | Abre modal de login, no redirige |

### Con sesión

| URL | Verificar |
|---|---|
| `/app/*` | Píldora no aparece (`return null`) |
| Sidebar | "Cerrar Sesión" visible |
| Drawer mobile | "Cerrar Sesión" visible |

---

## 7. Seguridad

| Check | Resultado |
|---|---|
| `getSession()` | ❌ No ✅ |
| `createServiceClient` | ❌ No ✅ |
| `href="/login"` en aviso | ❌ No ✅ |
| Logs de user/session/email | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ exitoso |

---

## 9. Próximo paso recomendado

QA visual en Preview: abrir `/app` en incógnito, confirmar que la píldora aparece
como overlay fixed sin consumir espacio, que "Iniciar sesión" abre el modal, y que
con sesión activa la píldora desaparece.
