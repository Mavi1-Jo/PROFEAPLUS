# Profe A+ — Ícono, metadata y navegación mobile

**Fecha:** 2026-05-10  
**Estado:** ✅ Implementado  
**Commit base:** `024967b`

---

## 1. Objetivo

Implementar el ícono A+ como favicon/app icon, actualizar el título de pestaña a formato corto, y reemplazar el menú mobile de barra inferior por un drawer lateral completo con la misma estructura agrupada que el sidebar de escritorio.

---

## 2. Ícono A+ agregado

**Fuente:** `C:\Users\<developer>\Downloads\ICONO_A_PLUS.png`  
**Herramienta de resize:** `sharp` (ya instalado en el proyecto)

| Destino | Tamaño | Uso |
|---|---|---|
| `public/brand/profe-a-icon.png` | 192×192 | Referencia/brand assets |
| `public/favicon.png` | 64×64 | Favicon en metadata |
| `public/icon-192.png` | 192×192 | PWA manifest |
| `public/icon-512.png` | 512×512 | PWA manifest |
| `public/apple-icon.png` | 180×180 | Apple touch icon |
| `src/app/icon.png` | 192×192 | Next.js App Router auto-favicon |
| `src/app/apple-icon.png` | 180×180 | Next.js App Router auto apple icon |

---

## 3. Favicon / app icons actualizados

Next.js App Router detecta automáticamente `src/app/icon.png` y `src/app/apple-icon.png` y los sirve como favicon y apple touch icon sin configuración adicional.

La metadata en `src/app/layout.tsx` también apunta explícitamente a `/favicon.png` y `/apple-icon.png` para compatibilidad máxima con browsers antiguos.

---

## 4. Metadata y título de pestaña

**Archivo:** `src/app/layout.tsx`

**Antes:**
```typescript
title: "Profe A+ — Tu Asistente Pedagógico",
description: "Plataforma de IA que ayuda a profesores chilenos..."
```

**Después:**
```typescript
title: {
  default: "Profe A+ | IA docente",
  template: "%s | Profe A+",
},
description: "Asistente pedagógico con IA para docentes.",
icons: {
  icon: [{ url: "/favicon.png", type: "image/png" }],
  apple: [{ url: "/apple-icon.png", type: "image/png" }],
},
manifest: "/manifest.json",
```

El `template: "%s | Profe A+"` hace que cada página con su propio `title` metadata muestre `"Nombre Página | Profe A+"` en la pestaña del navegador.

---

## 5. Manifest

**Archivo:** `public/manifest.json`

```json
{
  "name": "Profe A+",
  "short_name": "Profe A+",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ],
  "theme_color": "#0B1020",
  "background_color": "#0B1020",
  "display": "standalone"
}
```

---

## 6. Navegación mobile: antes vs después

### Antes

Barra inferior fija con 5 ítems planos (Inicio, Cursos, Alertas, Informes, Mensajes). Sin grupos, sin acordeones, sin secciones secundarias visibles.

```
┌─────────────────────────────────┐
│ [Inicio] [Cursos] [Alertas] ... │  ← bottom bar
└─────────────────────────────────┘
```

### Después

Hamburger en el header mobile abre un drawer lateral completo:

```
┌─ Profe A+  ──────────────── [X] ─┐
│ Inicio                            │
│ CURSOS Y ESTUDIANTES          ▾   │
│   Mis cursos                      │
│   Estudiantes                     │
│ EVALUACIONES                  ▾   │
│   Crear evaluaciones              │
│   Corregir con IA                 │
│   Notas y resultados              │
│   Banco de preguntas              │
│ SEGUIMIENTO                   ▾   │
│   Alertas                         │
│   Tareas pendientes               │
│   ...                             │
│ [Demo piloto] [Conoce Profe A+]   │
│ [Cerrar sesión]                   │
└───────────────────────────────────┘
```

**Cambios técnicos:**

| Archivo | Cambio |
|---|---|
| `src/components/app-sidebar.tsx` | Eliminado `mobileNav` array y `<nav>` de barra inferior |
| `src/components/mobile-nav-drawer.tsx` | **Nuevo** — drawer completo con todos los grupos y acordeones |
| `src/app/app/layout.tsx` | Reemplazado `MobileLogoutButton` en header por `<MobileNavDrawer>` con hamburger. Eliminado `mb-16` del main (ya no hay barra inferior) |

---

## 7. Persistencia de acordeones

El `MobileNavDrawer` usa la misma llave de localStorage que el desktop sidebar:
```
profea.sidebar.expandedGroups.v1
```

**Para usuarios autenticados:** Las preferencias se guardan en Supabase vía `updateNavigationGroupPreference()`. Al abrir el drawer, recibe `initialExpandedGroups` del servidor (mismas preferencias que el desktop).

**Para usuarios no autenticados:** Se lee/escribe directamente en `localStorage` en el inicializador de `useState` (sin `useEffect` para evitar cascading renders).

**Comportamiento:**
- Por defecto: todos los grupos abiertos
- Al colapsar/expandir: preferencia guardada
- Al seleccionar sección: drawer se cierra (via `onClick`)
- Al navegar: drawer se cierra

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 9 warnings pre-existentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 47 páginas compiladas |

---

## 9. Seguridad

| Check | Estado |
|---|---|
| Secretos en diff | NO |
| `.env.local` trackeado | NO |
| `supabase/.temp/` trackeado | NO |
| Nuevas migraciones | NO |
| Paquetes nuevos instalados | NO (sharp ya estaba) |
| Push realizado | NO |

---

## 10. Commit

Ver commit del repositorio para detalles de los archivos modificados.

---

*Generado por PROMPT UI BRAND 3 — 2026-05-10*
