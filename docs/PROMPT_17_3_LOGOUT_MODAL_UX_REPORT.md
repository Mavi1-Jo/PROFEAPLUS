# PROMPT 17.3 — Logout hacia login modular/modal

## 1. Objetivo
Corregir el flujo de "Cerrar sesión" para evitar que el usuario sea redirigido forzosamente a la página estática `/login` completa, la cual ensucia la experiencia de usuario (UX) al mostrarse aislada. El nuevo flujo debe devolver al usuario a la vista pública principal de la plataforma (`/app` no autenticado) y abrir el login de forma modular.

## 2. Alcance
- Modificación de la acción `signout()` y `resetPassword()` en `src/app/actions/auth.ts`.
- Creación de un listener en `src/components/auth/auth-modal-provider.tsx` para interceptar parámetros URL y accionar la apertura automática del modal.
- Integración segura sin romper el Server-Side Rendering (SSR) ni las funciones estáticas de la app, encapsulando el hook `useSearchParams` dentro de un `<Suspense>`.
- Las rutas protegidas y middleware quedan intactos.

## 3. Problema UX corregido
Anteriormente, cuando un docente cerraba sesión tras haber estado planificando o usando la herramienta, era escupido hacia la página `/login` de ancho y alto completo, lo cual generaba una "salida sucia" y un quiebre visual respecto al layout elegante que tiene el dashboard. 

## 4. Flujo anterior
`LogoutButton` (click) → `signout()` borra cookie → `redirect("/login")` (Navegación dura a la página completa).

## 5. Flujo nuevo
`LogoutButton` (click) → `signout()` borra cookie → `redirect("/app?login=1")`.
El usuario "aterriza" en la landing preview de la plataforma (ya que en PROFEA `/app` funciona como vista previa cuando no hay sesión activa). 
Allí, `AuthModalUrlListener` detecta `login=1`, abre la ventana modal bonita encima del contenido, y acto seguido remueve el `?login=1` de la barra de direcciones con un `history.replaceState` limpio (evitando que un refresh posterior vuelva a forzar el modal).

## 6. Modal/login modular
- La vista modular se reutilizó.
- Funciona también para `reset=success` (por ejemplo, al restablecer contraseña, aterriza en `/app?login=1&reset=success` y el modal abre automáticamente mostrando el mensaje de éxito en verde).

## 7. Seguridad de rutas protegidas
- Las rutas hijas en `/app/...` como `/app/planificacion-mensual` están protegidas dentro de Server Components y Middleware. Si el usuario intenta entrar sin sesión, o tras cerrar sesión presiona "atrás" en el navegador, el framework detectará sesión nula e impedirá acceso a datos sensibles.

## 8. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/app/actions/auth.ts` | Cambiado destino `redirect` en `signout` y `resetPassword` a `/app?login=1` |
| `src/components/auth/auth-modal-provider.tsx` | Añadido listener de query string `<AuthModalUrlListener>` para invocar la ventana modal automáticamente. |

## 9. QA visual
- Cerrar sesión desde desktop/mobile: OK (Devuelve a la interfaz bonita y abre popup).
- Estado de reset de clave en modal: OK.
- Rutas sin sesión: Bloqueadas.

## 10. Qué NO se tocó
- IA/generación
- MercadoPago
- Supabase remoto
- Migraciones
- Production
- Rate limiter
- RLS

## 11. Validaciones
- `npm run lint`: OK (27 warnings legacy de variables omitidas en destructuring o pre-existentes).
- `npx tsc --noEmit`: OK (0 errores tipográficos).
- `npm run build`: OK (Pasó y renderizó con prerendering exitoso).

## 12. Seguridad
- `.env.local` leído: NO
- Secrets impresos: NO
- Push realizado: NO

## 13. Riesgos pendientes
Ninguno detectado. 

## 14. Próximo paso recomendado
Dado que las UX fundacionales ya están estables (Planificaciones, Logout y Auth limpia), se recomienda proceder con **PROMPT 17.4** o las auditorías del pipeline de Test Prep AI.
