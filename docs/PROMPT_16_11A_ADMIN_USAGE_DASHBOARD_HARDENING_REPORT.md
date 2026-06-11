# PROMPT 16.11A — Hardening Admin Usage Dashboard

## 1. Objetivo
Realizar el hardening y auditoría de seguridad del nuevo "Admin Usage Dashboard" de PROFEA+, confirmando la ruta real expuesta por el enrutador de Next.js, validando que el `service_role` jamás se exponga al cliente, certificando los guardias de acceso por rol, y comprobando la correcta sanitización de metadatos confidenciales en la interfaz visual.

## 2. Ruta real validada
- **Directorio Físico**: `src/app/app/admin/usage`
- **URL Pública/Privada**: `/app/admin/usage` (dado que la primera carpeta `app` es la reservada del enrutador de Next.js).
- Ambas fueron documentadas correctamente. El dashboard funciona bajo el endpoint `/app/admin/usage`.

## 3. Seguridad service role
- Se auditaron `admin-usage.ts` y `page.tsx`.
- **Inyección Backend**: `createServiceClient()` (que instancia el cliente de Supabase con `service_role`) se ejecuta exclusivamente del lado del servidor (Server Action etiquetada con `"use server"`).
- **Control Previo**: La primera línea del Server Action y de la Página es `await requireAdmin()`, que interrumpe la ejecución con un `404 Not Found` en caso de que el `user_id` o `email` en sesión no estén explícitamente autorizados en `admin_users` de PostgreSQL o el entorno de servidor.
- **Exposición de Variables**: No se imprimen ni el JWT del service role, ni las API Keys, ni URLs.
- **Riesgo Resuelto**: El uso del bypass de Row Level Security (RLS) se efectúa de manera hermética y sanitizada.

## 4. Permisos admin
- **No autenticado**: Lanzamiento inmediato de `404` mediante `requireAdmin()`.
- **Usuario Normal**: Lanzamiento inmediato de `404` ocultando la propia existencia del endpoint.
- **Usuario Admin**: Pasa la validación `requireAdmin()`, se ejecuta la agregación en BD y se renderiza el layout del Dashboard interno.

## 5. Sanitización
- **Emails visibles**: Ninguno (La query solo trae `user_id` y es silenciada).
- **User IDs completos**: Ninguno. Todos los usuarios en la tabla de cooldowns son presentados como `user_****XXXX` usando substracción.
- **Metadata visible**: Completamente excluida de los `.select()`.
- **Prompts / Respuestas IA**: No existen, ni son recuperadas.

## 6. Estados vacíos y errores seguros
- **Tablas vacías**: Cuando las consultas a las tablas `ai_usage_events` o `feature_cooldowns` retornan un dataset vacío, los arrays `[]` renderizan sus respectivos `empty states` en la tabla ("No hay datos en este periodo").
- **Error Query / No migrado**: Ante errores de la base de datos (por ejemplo, si el entorno no ha corrido las migraciones necesarias para las nuevas tablas de Rate Limiting), la pantalla falla elegantemente atrapando la excepción mediante un bloque `try/catch` de base, retornando una UI estándar y sin escupir stack traces al navegador.

## 7. QA visual
El renderizado del layout no presenta roturas estructurales, el uso de las tarjetas es claro y responsivo. No hay desbordamientos (overflows) al truncar los textos de operaciones largas.

## 8. Qué NO se tocó
- NO se tocó MercadoPago.
- NO se tocó el Supabase remoto.
- NO se tocaron las ramas o despliegues productivos.
- NO se introdujeron bugs de TypeScript.

## 9. Validaciones
- `npm run lint` -> Aprobado (0 errores).
- `npx tsc --noEmit` -> Aprobado (0 errores).
- `npm run build` -> Aprobado (construcción óptima para App Router).

## 10. Seguridad
- Cero secretos expuestos.
- Entorno validado sin fugas de credenciales en terminal o navegador.

## 11. Riesgos pendientes
Ninguno detectado. El ecosistema Admin está seguro y listo para auditorías de uso cuando pasemos a Producción.

## 12. Próximo paso recomendado
**PROMPT 16.12 — QA Sandbox Checkout y Activación PROFEA+**: Proceder a simular suscripciones exitosas de punta a punta con MercadoPago STAGING.
