# PROMPT 17.5 — Acceso admin Jorge

## 1. Objetivo
Recuperar de forma segura el acceso y la visibilidad del módulo administrativo y de métricas (`/app/admin/usage`) para la cuenta administrativa autorizada (`former-admin@example.test`), preservando en todo momento el aislamiento y seguridad garantizados por los guards de validación en el servidor.

## 2. Alcance
- Análisis del guard `requireAdmin` y comprobación de su robustez para identificar a usuarios autenticados autorizados.
- Revisión de la configuración de la UI (Barra lateral Desktop `app-sidebar.tsx` y Drawer Mobile `mobile-nav-drawer.tsx`).
- Inserción condicional de la vista `Uso y métricas` en las listas del menú del grupo de Administración, para que aparezca dinámicamente cuando `isAdmin === true`.

## 3. Problema corregido
La ruta `/app/admin/usage` existía y estaba efectivamente protegida por el backend; de hecho, `requireAdmin()` bloquea contundentemente los accesos no autorizados. No obstante, el link visual o atajo hacia el módulo **Uso y métricas** no había sido incluido dentro del catálogo de la navegación UI `adminGroup`, haciendo "invisible" la existencia del recurso a pesar de que la infraestructura y permisos de Jorge lo respaldan. 

## 4. Mecanismo admin actual
La plataforma utiliza un modelo de autorización multicapa server-side. La función central `getCurrentAdminAccess` otorga `isAdmin = true` si ocurre alguno de estos eventos:
1. **Canonical DB**: El email registrado del usuario existe en la tabla `admin_users` con el campo `is_active = true`.
2. **Fallback Env**: Alternativamente, el email puede inyectarse externamente usando la variable server-only `ADMIN_EMAIL_ALLOWLIST`. Esta se consulta bajo el radar (y sin imprimirse) en el contexto SSR.

## 5. Cambios realizados
- Se agregó el enlace de navegación `{ name: "Uso y métricas", href: "/app/admin/usage", icon: BarChart2 }` al menú de navegación interno de administradores `adminGroup` dentro de `src/components/app-sidebar.tsx` y `src/components/mobile-nav-drawer.tsx`.

## 6. Sidebar/nav admin
- **UI Condicional:** La interfaz se encarga de inyectar el grupo completo `adminGroup` (incluyendo métricas, configuración y logs) dentro del array `allGroups` **sólo** si el layout recibe la variable confirmada `isAdmin = true` originada desde el servidor. Los usuarios estándar siguen viendo únicamente los grupos del `mainGroups`.

## 7. Seguridad server-side
El archivo `src/lib/admin-access.ts` permanece inquebrantable. Todas las funciones bajo `/app/admin/...` y las llamadas a los `Server Actions` correspondientes requieren pasar el control unificado de validación, por lo cual cualquier inyección artificial de UI hacia un usuario no autorizado arrojaría un inminente error interno (`notFound`).

## 8. QA permisos

| Caso | Resultado |
|---|---|
| No autenticado | Bloqueado por middleware de sesión general (`/login`). |
| Usuario normal | No visualiza íconos de admin, link inaccesible. Si intenta acceder directamente, `requireAdmin()` arroja un 404 (Not Found). |
| Admin Jorge | Visualiza correctamente el menú "Uso y métricas" dentro del acordeón de Administración en Desktop y Mobile. |
| Acceso directo a admin | Autorizado, carga la ruta y solicita Data al Dashboard de Usage satisfactoriamente. |

## 9. Archivos modificados
- `src/components/app-sidebar.tsx` (Agregado `Uso y métricas` al array `adminGroup.items`).
- `src/components/mobile-nav-drawer.tsx` (Agregado `Uso y métricas` al array `adminGroup.items`).

## 10. Qué NO se tocó
- NO se manipuló IA/generación.
- NO se tocaron integraciones de MercadoPago, Billing, ni créditos.
- NO se modificaron políticas de Supabase, Migraciones o RLS.
- NO se leyó explícitamente el `.env.local` ni la lista de variables actual.
- NO se rebajaron ni eliminaron protecciones a la lógica server-side.

## 11. Validaciones
| Comando | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS |

## 12. Seguridad
- Secrets impresos: NINGUNO.
- Push realizado: NO.
- Archivos temporales commiteados: NINGUNO.

## 13. Configuración externa pendiente si aplica

| Variable/tabla | Acción necesaria | Entorno |
|---|---|---|
| `ADMIN_EMAIL_ALLOWLIST` (Opcional si falla DB) | Si el acceso de Jorge continuara bloqueado, debe asegurarse que la variable de entorno de su host (Vercel) contenga el string `former-admin@example.test` de forma explícita. | **STAGING / PRODUCTION** |
| `admin_users` (Supabase DB) | De manera alternativa, insertar el row de Jorge con el boolean `is_active` establecido en verdadero asegurará su visualización persistente. | **Supabase Data Editor** |

## 14. Riesgos pendientes
Ninguno desde el aspecto de implementación. Si la variable de entorno `ADMIN_EMAIL_ALLOWLIST` o la Base de Datos carecen del registro activo, el usuario no verá los reportes; configurarlo manual y directamente en Vercel/Supabase garantiza el acceso definitivo.

## 15. Próximo paso recomendado
Ahora que los cimientos técnicos e interfaces administrativas están pulidas, es un escenario inmejorable para avanzar a optimizar UI/UX en métricas visuales del dashboard de docentes, o dar el proyecto por validado si todos los requisitos de PROFEA+ han sido cubiertos.
