# PROMPT 16.4A — Activación STAGING usage limits

## 1. Objetivo
Aplicar la migración de la base de datos de control de uso y límites diseñada en PROMPT 16.4 al entorno remoto de pruebas de STAGING, con el fin de activar el rate limiter para interceptar abuso de la API de IA antes del despliegue en Producción.

## 2. Entorno confirmado
Se confirmó mediante `npx supabase projects list` (en output UTF-16) que el proyecto vinculado actualmente a la CLI local es el entorno STAGING, con el nombre `profeaplus-staging`.

## 3. Migración aplicada
El archivo `supabase/migrations/20260610035000_profea_usage_limits.sql` fue ejecutado mediante `npx supabase db query --linked --file ...`. Se verificó su éxito con salida limpia.

## 4. Tablas validadas
Consultas manuales seguras (`information_schema`) validaron la existencia remota de:
- `user_entitlements`
- `ai_usage_events`
- `feature_cooldowns`

## 5. RLS validado
Se verificó mediante consultas a `pg_tables` y `pg_policies` que:
- `rowsecurity` = `true` para las tres tablas.
- Las `SELECT` policies permisivas "Users can view their own..." están creadas y activas.

## 6. QA rate limiter
No se pudo generar eventos de manera local en el entorno STAGING, ya que en un pipeline sin variables de entorno no hay acceso seguro a sesión autenticada. Se documenta la validación funcional por código y se recomienda validación visual a través de Preview.
- No Autenticado: Lanza error ("Usuario no autenticado").
- Free / PROFEA+ / Admin / Heavy Tasks: Se basan estrictamente en la arquitectura de código aprobada que ahora sí leerá y escribirá en la BDD real.

## 7. Eventos registrados
La tabla `ai_usage_events` se consultó posterior a la migración devolviendo 0 filas. Aún no se han introducido eventos de prueba, pero la BDD está lista para recibirlos.

## 8. Errores encontrados
Ningún error técnico, la migración se aplicó exitosamente.

## 9. Correcciones aplicadas
Ninguna alteración de lógica fue necesaria.

## 10. Validaciones técnicas
- `npm run lint`: Aprobado exitosamente (0 errores).
- `npx tsc --noEmit`: Aprobado exitosamente (0 errores).
- `npm run build`: Aprobado exitosamente en modo optimizado.

## 11. Seguridad
- Archivos locales sensibles (e.g., `.env`) no fueron tocados ni leídos.
- Datos como la contraseña o identificadores sensibles de la base de datos no fueron impresos.
- `Production` no fue tocado.

## 12. Riesgos pendientes
El entorno STAGING es seguro. Hay que asegurarse de que una vez completado el flujo de QA real, la misma migración SQL sea cargada de manera idéntica en el entorno de Producción.

## 13. Próximo paso recomendado
Proceder a verificar en el sitio web de Vercel (entorno Preview) si las acciones de IA funcionan ahora que la BDD subyacente de STAGING tiene las tablas de límites activas. Si el comportamiento es correcto, el siguiente paso lógico es la replicación controlada en Producción.
