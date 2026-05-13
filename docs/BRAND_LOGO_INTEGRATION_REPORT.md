# PROFEA A+ — Integración de logo claro/oscuro

## 1. Objetivo
Reemplazar el texto "PROFEA" y los íconos de marcador de posición por el logo oficial de Profe A+, con soporte nativo para temas claro y oscuro.

## 2. Assets agregados
Se han desplegado los siguientes archivos en `public/brand/`:
- `profe-a-logo-light.png`: Logo con texto oscuro para fondos claros.
- `profe-a-logo-dark.png`: Logo con texto blanco para fondos oscuros.

## 3. Componente creado
Se ha creado el componente `BrandLogo` en `src/components/brand-logo.tsx`:
- Utiliza `next/image` para optimización.
- Alterna automáticamente entre logos usando las clases `dark:hidden` y `dark:block`.
- Es totalmente personalizable mediante props (`className`, `imageClassName`, `href`, `priority`).

## 4. Ubicaciones modificadas
Se ha integrado el logo en los siguientes puntos clave:
- **Sidebar Desktop**: `src/components/app-sidebar.tsx`
- **Header Mobile**: `src/app/app/layout.tsx`
- **Páginas de Autenticación**:
    - `src/app/login/page.tsx`
    - `src/app/signup/page.tsx`
    - `src/app/forgot-password/page.tsx`
    - `src/app/reset-password/page.tsx`
- **Landing Page**: `src/app/conoce-profea/page.tsx` (Navbar y Footer).

## 5. Criterios UX/UI aplicados
- **Consistencia**: El logo mantiene su proporción original mediante `object-contain`.
- **Visibilidad Mejorada**: Se han incrementado los tamaños para compensar el padding interno de las imágenes originales:
    - **Sidebar Desktop**: Ajustado a `max-h-14` (dentro de contenedor de 16).
    - **Header Mobile**: Ajustado a `max-h-12`.
    - **Páginas de Auth**: Ajustado a `max-h-24` para un impacto visual premium.
    - **Landing Page**: Navbar ajustado a `max-h-12`.
- **Accesibilidad**: Se ha incluido `alt="Profe A+"` y soporte para `sr-only` text.

## 6. Validaciones técnicas
| Comando | Resultado |
|---|---|
| `npm run lint` | Pasado (Advertencias de imports no usados corregidas) |
| `npx tsc --noEmit` | Pasado |
| `npm run build` | Pasado |

## 7. Seguridad
- No se han expuesto secretos.
- `.env.local` y `supabase/.temp` permanecen ignorados.
- Se han utilizado rutas relativas para los assets.

## 8. Commit
- **Mensaje**: `feat: add responsive light and dark brand logo`
- **Push realizado**: NO
