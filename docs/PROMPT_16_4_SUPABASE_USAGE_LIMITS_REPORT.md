# PROMPT 16.4 — Supabase usage limits PROFEA+

## 1. Objetivo
Implementar un sistema real de rate limiting y control de uso basado en capas (Advanced, Standard, Basic, Heavy) que reemplace al obsoleto modelo de créditos y cubra el hueco temporal de seguridad dejado en el puente transitorio (16.3).

## 2. Riesgo que corrige
Previene que usuarios autenticados usen la API de IA indiscriminadamente sin descontar saldo ni chocar contra límites.

## 3. Tablas creadas
Migración local: `supabase/migrations/20260610035000_profea_usage_limits.sql`
- `user_entitlements`: Para saber qué plan y privilegios tiene el usuario.
- `ai_usage_events`: Ledger de eventos de consumo con metadata estructurada para conteo estadístico y de límites.
- `feature_cooldowns`: Para imponer pausas forzadas luego del abuso/agotamiento de tareas pesadas (Heavy).

## 4. RLS
Habilitado en las 3 tablas. El usuario sólo puede hacer `SELECT` de sus propios registros. `INSERT`/`UPDATE` se maneja puramente desde el backend usando un service client.

## 5. Límites Free
- Advanced: 0 / 0
- Standard: 5 / 25
- Basic: 20 / 80
- Heavy: 0 / 0

## 6. Límites PROFEA+
- Advanced: 35 / 140
- Standard: 120 / 500
- Basic: 250 / 900
- Heavy: 8 / 30

## 7. Límites Admin
- Todos: 999 / 9999 (Ilimitado virtualmente para pruebas QA y staff).

## 8. Clasificación de operaciones
Las operaciones legacy (ej. `monthly planning`) se mapean a nuevas `taskClass` (ej. `heavy_planning_monthly`) con un peso y capa base. Si no coincide, cae en `generic` de peso 1.

## 9. Degradación
Si un usuario agota el cupo de IA Avanzada en una tarea no pesada (ej. `test_prep`), el backend de `runWithProfeaUsage` intentará degradar silenciosamente a la capa `Standard`, y luego a la `Basic`, para no bloquear al usuario si este tiene cupos bajos.

## 10. Cooldown
Si una tarea pesada (`heavy`) sobrepasa su límite diario/semanal, en lugar de intentar degradar su calidad (lo cual sería contraproducente en planificaciones largas), se bloquea y se emite un cooldown temporal (4 horas).

## 11. Integración con runWithProfeaUsage
Se reemplazó el archivo transitorio. Ahora se lee `user_entitlements`, se verifican las tablas de uso para sacar la suma diaria/semanal del usuario, se valida el límite correspondiente, y si todo sale bien se ejecuta la IA y se registra el evento en `ai_usage_events`.

## 12. Compatibilidad runWithAiCredits
Se mantiene 100% igual y funcional. Los módulos actuales no sintieron el cambio.

## 13. QA realizado
Validación de código lógica y tipado TypeScript estricto. (No se probaron queries reales porque la base de datos remota no fue tocada).

## 14. Seguridad
- Archivos `.env` ignorados.
- Ningún push remoto fue forzado.
- Operaciones realizadas localmente mediante Supabase CLI (solo SQL creation).

## 15. Validaciones
- `npm run lint`: Aprobado (0 errores).
- `npx tsc --noEmit`: Aprobado (0 errores).
- `npm run build`: Aprobado exitosamente (Exit code 0).

## 16. Migración STAGING
NO ejecutada (conforme al protocolo de seguridad de no aplicar si no se ha validado explícitamente el entorno STAGING). La migración SQL queda como archivo estático.

## 17. Riesgos pendientes
El código fallará en tiempo de ejecución (lanzando Warnings internos) y hará Bypass en `runWithProfeaUsage` si las tablas de Supabase no existen en el entorno final, pero no romperá la UI para los usuarios.

## 18. Próximo paso recomendado
Proceder con el despliegue a STAGING de la migración SQL recién creada, para que la tabla comience a acumular datos en el entorno de pruebas.
