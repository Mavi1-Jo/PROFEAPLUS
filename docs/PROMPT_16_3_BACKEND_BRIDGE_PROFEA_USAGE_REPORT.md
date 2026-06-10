# PROMPT 16.3 — Backend bridge PROFEA+ usage

## 1. Objetivo
Evitar que la falta de saldo en el antiguo motor de créditos bloquee el uso de funciones de IA (ya que la UI de créditos fue ocultada en el Prompt 16.2), creando un puente transitorio que mantenga la compatibilidad interna de código sin tocar la base de datos real.

## 2. Problema actual
Los usuarios que agotaban su saldo seguían siendo bloqueados por el backend ("No tienes Créditos IA suficientes para esta operación"), creando inconsistencia puesto que en la UI ya no hay saldos visibles ni opciones de recarga.

## 3. Decisión técnica
Crear `runWithProfeaUsage`, un guardián temporal que se salta la lógica de Supabase RPC de reserva/descuento de créditos y ejecuta la acción directamente, devolviendo un resultado compatible con `RunWithAiCreditsResult`. Se modificó `runWithAiCredits` en `ai-credit-guard.ts` para que delege su invocación por completo a esta nueva función.

## 4. `runWithAiCredits` antes
Intentaba:
1. Validar el feature flag.
2. Asegurar el otorgamiento mensual.
3. Llamar `reserveCredits` en base de datos.
4. Si fallaba, lanzar error `INSUFFICIENT_CREDITS`.
5. Ejecutar la función IA.
6. Llamar `commitCredits` o `refundCredits`.

## 5. `runWithProfeaUsage` nuevo
Realiza lo siguiente:
1. Valida usuario autenticado.
2. Registra log informativo interno.
3. Ejecuta la función IA (`execute()`).
4. Intenta, mediante best-effort, registrar el contador de `recordUsageEvent` en legacy (para no apagar el panel de estadísticas admin aún), sin que sus fallas bloqueen a la IA.
5. Retorna `{ result, credits: { ... } }` simulando un saldo posterior seguro.

## 6. Compatibilidad mantenida
Todas las importaciones, `imports` y parámetros nombrados (userId, operationType, execute) que ya usaban los Server Actions siguen funcionando sin cambiar ni una línea de código fuente dentro de cada módulo.

## 7. Qué errores siguen bloqueando
- Fallas reales de la API de Google Gemini (Ej: sobrecarga, timeout).
- Bloqueos de RLS / Permisos de Supabase si la función accede a datos protegidos.
- Usuarios no autenticados en invocación de la guardia.

## 8. Qué errores ya no bloquean
- `INSUFFICIENT_CREDITS`.
- `CREDIT_ENGINE_UNAVAILABLE`.
- Fallos en el RPC `profea_reserve_credits`.

## 9. Módulos auditados
- Planificación mensual (`actions/monthly-planning.ts`)
- Planificación semanal
- Preparación pruebas (`actions/test-prep.ts`)
- Evaluaciones
- Informes
Ninguno falló al compilar.

## 10. Qué NO se tocó
- No se borró el código legacy en `lib/credits.ts`.
- No se borraron las tablas `credit_wallets` ni las RPC en Supabase.
- MercadoPago ni webhooks tocados.

## 11. Validaciones
- `npm run lint`: Aprobado (0 errores).
- `npx tsc --noEmit`: Aprobado (0 errores).
- `npm run build`: Aprobado exitosamente (Exit code 0).

## 12. Seguridad
- Archivos `.env` ignorados.
- Ningún push remoto fue forzado.

## 13. Riesgos pendientes
Riesgo de que el "Puente Temporal" quede como permanente, permitiendo a los usuarios consumir API sin límites diarios de seguridad. Para evitar fraude o sobreconsumo de Gemini Flash, es urgente implementar el medidor real de PROFEA+ (Prompt 16.4+).

## 14. Próximo paso recomendado
Proceder con el **Prompt 16.4**: Diseñar la tabla `user_entitlements` y la lógica de límites diarios/semanales (rate limiting real) para sustituir el puente transitorio por una defensa real contra sobreuso.
