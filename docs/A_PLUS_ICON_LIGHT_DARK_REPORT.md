# Profe A+ — Ícono A+ claro/oscuro

**Fecha:** 2026-05-17
**Estado:** ✅ Implementado
**Commit base:** `c33fcb6`

---

## 1. Objetivo

Agregar variantes claro/oscuro del ícono A+ para favicon, app icon y assets PWA, sin modificar el logo completo Profe A+.

---

## 2. Imágenes fuente

| Imagen | Ruta | Uso |
|---|---|---|
| Imagen 1 | `C:\Users\<developer>\Downloads\ICONO_A_PLUS.png` | Modo normal / claro |
| Imagen 2 | `C:\Users\<developer>\Downloads\ICONO_A_PLUS_MODO_OSCURO.png` | Modo oscuro |

---

## 3. Assets generados

| Archivo | Tamaño | Fuente | Uso |
|---|---|---|---|
| `public/brand/profe-a-icon-light.png` | 192×192 | Imagen 1 | Brand asset claro |
| `public/brand/profe-a-icon-dark.png` | 192×192 | Imagen 2 | Brand asset oscuro |
| `public/favicon-light.png` | 64×64 | Imagen 1 | Favicon modo claro |
| `public/favicon-dark.png` | 64×64 | Imagen 2 | Favicon modo oscuro |
| `public/icon-192-light.png` | 192×192 | Imagen 1 | App icon claro |
| `public/icon-192-dark.png` | 192×192 | Imagen 2 | App icon oscuro |
| `public/icon-512-light.png` | 512×512 | Imagen 1 | App icon claro |
| `public/icon-512-dark.png` | 512×512 | Imagen 2 | App icon oscuro |
| `public/favicon.png` | 64×64 | Imagen 1 | Favicon default universal |
| `public/icon-192.png` | 192×192 | Imagen 1 | App icon default |
| `public/icon-512.png` | 512×512 | Imagen 1 | App icon default |
| `public/apple-icon.png` | 180×180 | Imagen 1 | Apple touch icon |
| `src/app/icon.png` | 192×192 | Imagen 1 | Next.js App Router auto-favicon |
| `src/app/apple-icon.png` | 180×180 | Imagen 1 | Next.js App Router auto apple icon |

Herramienta: `sharp` (ya instalado, sin nuevas dependencias).

---

## 4. Metadata favicon claro/oscuro

**Archivo:** `src/app/layout.tsx`

```typescript
icons: {
  icon: [
    { url: "/favicon-light.png", type: "image/png", media: "(prefers-color-scheme: light)" },
    { url: "/favicon-dark.png", type: "image/png", media: "(prefers-color-scheme: dark)" },
    { url: "/favicon.png", type: "image/png" },
  ],
  apple: [{ url: "/apple-icon.png", type: "image/png" }],
},
```

Navegadores modernos que soportan `prefers-color-scheme` en `<link rel="icon">` verán el ícono apropiado según el tema del sistema. Navegadores que no lo soporten usan el fallback `/favicon.png`.

---

## 5. Manifest / app icons

**Archivo:** `public/manifest.json` — sin cambios (usa default universal `/icon-192.png` y `/icon-512.png`, ambos actualizados con imagen 1).

---

## 6. Logo completo no modificado

| Archivo | Estado |
|---|---|
| `public/brand/profe-a-logo-light.png` | No modificado |
| `public/brand/profe-a-logo-dark.png` | No modificado |

Verificado con `git diff` — sin cambios en estos archivos.

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 9 warnings pre-existentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 47 páginas compiladas |

---

## 8. Seguridad

| Check | Estado |
|---|---|
| `.env.local` trackeado | NO |
| `supabase/.temp/` trackeado | NO |
| Secretos hardcodeados | NO |
| Migraciones nuevas | NO |
| Push realizado | NO |

---

## 9. Commit

Ver commit del repositorio para detalles de los archivos modificados.

---

*Generado por PROMPT UI BRAND 4 — 2026-05-17*
