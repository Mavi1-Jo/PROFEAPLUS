# PROMPT 16.11 — Admin Usage Dashboard básico

## 1. Objetivo
Crear un dashboard de administración básico para monitorear el uso de la IA de PROFEA+, visualizando eventos, métricas de bloqueo, degradación, tier de modelos y operaciones de manera agregada sin comprometer información confidencial de los usuarios.

## 2. Alcance
- Creación de ruta interna para uso exclusivo de administradores.
- Extracción de métricas clave (eventos permitidos vs bloqueados).
- Generación de tarjetas de resumen, tablas por operaciones y listado de cooldowns activos.
- Sanitización total de la data (sin contenido de documentos, parcialización de UUIDs y exclusión de metadatos sensibles).

## 3. Estructura admin detectada
Se validó la existencia de una tabla `admin_users` junto con un helper `is_current_user_admin()` en la migración `20260507000000_admin_access.sql`.
Adicionalmente, se encontró el guard de servidor preexistente `requireAdmin()` en `src/lib/admin-access.ts`, el cual detiene la ejecución retornando `404 Not Found` en caso de que el solicitante no tenga los permisos necesarios (ya sea por la tabla de base de datos o por `ADMIN_EMAIL_ALLOWLIST` de entorno). Se reutilizó este módulo de seguridad.

## 4. Seguridad y permisos
- La ruta fue asegurada ejecutando `await requireAdmin();` en la primera línea.
- La extracción de datos utiliza `createServiceClient()` proveniente de `src/lib/supabase/service.ts`, asegurando acceso a las tablas a pesar de la RLS, permitiendo generar métricas correctas del sistema para el admin, ya autorizado.

## 5. Datos consultados
Se interactuó únicamente con tres tablas creadas durante la migración de la fase 16.4:
- `ai_usage_events`
- `feature_cooldowns`

## 6. Métricas implementadas
- **Resumen general**: Eventos 24h, 7d, 30d, eventos bloqueados, eventos degradados, total de cooldowns activos y cuenta de usuarios únicos.
- **Top de operaciones**: Las 10 operaciones de IA más invocadas por los usuarios.
- **Tiers de modelo**: Distribución agregada del modelo seleccionado o degradado (ej. gemini-1.5-flash).
- **Tipos de tarea**: Distribución agregada según el peso del `task_class` en la tabla.

## 7. UI implementada
Se creó una única página (`/app/app/admin/usage/page.tsx`) siguiendo el diseño de Next.js App Router y utilizando elementos pre-estilizados de tailwind estándar sin necesidad de instalar o portar componentes `Alert` ni `Badge` externos de `shadcn/ui` que no se encontraban en la carpeta `ui`.
Se incluyó un manejo de error "elegante" y visible ante la posibilidad de que la ruta se visite en un entorno de desarrollo en el que la migración SQL `16.4` aún no se ha ejecutado.

## 8. Sanitización de datos
Los reportes tabulares de "últimos eventos" fueron programados excluyendo de la query campos que pudieran delatar metadatos de los estudiantes o contenidos generados.
Los `user_id` de la tabla de "cooldowns activos" fueron censurados bajo el formato `user_****ABCD`.

## 9. QA permisos
| Caso | Resultado |
|---|---|
| No autenticado | Retorna 404 seguro (por `requireAdmin()`). |
| Usuario normal | Retorna 404 seguro (por `requireAdmin()`). |
| Admin | Accede al panel métrico completo. |
| Tablas vacías | Las tablas renderizan el fallback elegante "No hay datos en este periodo" y los números marcan `0`. |
| Error query / No Migrado | La UI renderiza la Alerta roja "Panel no disponible" gracias a un soft query de validación. |

## 10. QA visual
| Ruta | Resultado |
|---|---|
| `/app/app/admin/usage` | Aprobado. Carga de dashboard con Tailwind, sin layout roto. |
| `/app/billing` | Intacto. No afectó layouts externos. |

## 11. Qué NO se tocó
- NO se tocó MercadoPago.
- NO se tocó Supabase remoto (solamente se leen datos de la base de datos).
- NO se tocó Producción.
- NO se ejecutaron migraciones.
- NO se cambió Rate Limiter.
- NO se agregó hipervínculo público a la barra lateral.

## 12. Validaciones
- `npm run lint` -> Aprobado (warnings legados esperados y documentados en 16.10, sin nuevos).
- `npx tsc --noEmit` -> Aprobado.
- `npm run build` -> Aprobado.

## 13. Seguridad
- Secretos expuestos: Ninguno.
- Modificación destructiva a la BD: Nula.
- `.env.local`: No fue abierto.

## 14. Riesgos pendientes
El uso masivo de métricas de cuenta completa mediante `service_role` podría resultar lento en sistemas productivos si la tabla sobrepasa los millones de filas sin índices en fechas. Sin embargo, dado el alcance `head: true` para counts y la arquitectura STAGING, el rendimiento no es una preocupación actual inmediata. 

## 15. Próximo paso recomendado
El sistema Rate Limiter de PROFEA+ se ha migrado e instrumentado analíticamente. Con un frontend funcional y admin monitoring listo, el próximo paso mandatorio es **PROMPT 16.12: QA Sandbox Checkout y Activación PROFEA+**, realizando al fin el end-to-end de MercadoPago.
