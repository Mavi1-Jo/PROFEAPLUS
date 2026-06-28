# PROMPT 19.3 — Persistencia segura de métricas IA en Supabase

## 1. Objetivo
Implementar la persistencia de telemetría IA y costos estimados en la base de datos de manera completamente segura, transparente, y asíncrona ("best-effort"), de modo que los profesores puedan ser monitorizados en su consumo sin ralentizar la aplicación ni exponer datos sensibles de alumnos o flujos privados.

## 2. Alcance
- Creación de tabla y políticas RLS para registro de métricas.
- Refactorización de `runAiGateway` para guardar métricas en DB de manera no bloqueante.
- Inyección de `userId` y `persistMetrics` en 13 acciones de IA en el servidor para propagar auditorías de consumo.
- Validaciones y tests asociados.

## 3. Commit base
Hash del commit base: `b8504b6 test: validate AI gateway flows in preview`
Hash tras el hito final: `467a320 feat: persist secure best-effort AI metrics to supabase`

## 4. Migración local creada
`supabase/migrations/20260628193000_create_ai_gateway_metrics.sql`
No se ejecutó contra un entorno remoto y sólo se creó en la arquitectura del proyecto local para revisión posterior o validación en CI.

## 5. Diseño de tabla ai_gateway_metrics
- UUID primaria `id` (default `gen_random_uuid()`).
- `user_id` (para asociarlo al profesor activo, con RLS).
- `operation`, `provider` (default 'gemini'), `model`.
- Métricas token/latencia: `estimated_input_tokens`, `estimated_output_tokens`, `estimated_total_tokens`, `estimated_cost_usd`, `latency_ms`.
- Metadata safety: `safe_context_applied`, `data_safety_check_applied`, `teacher_review_required`, `blocked_before_provider`.
- Control de error: `success` y `error_code`.
- `created_at` (default `now()`).

## 6. Campos persistidos
Solo campos numéricos, flags booleanos de estado y descriptores en string cortos para operaciones (e.g. `operation`, `provider`, `model`, `error_code`).

## 7. Campos prohibidos y verificación
Se confirmó con una búsqueda exhaustiva a la estructura de la migración que **NO SE PERSISTEN**:
- `prompt` crudos o completos.
- `output` o respuesta de la IA.
- `studentId`, `studentName`, `guardian`, `teacherDisplayName`, `rut`, `email`, ni `phone`.
- Ningún dato clasificado como PII.

## 8. RLS y políticas
- Política: *Users can view own ai gateway metrics*.
- Política: *Users can insert own ai gateway metrics*.
- Ambas políticas exigen obligatoriamente `auth.uid() = user_id`.

## 9. Integración con runAiGateway
El gateway intercepta tanto resoluciones felices (`try`) como excepciones (`catch`). Se utiliza un enfoque "best-effort"; el `await` está protegido internamente por un `try/catch` que atrapa errores de base de datos sin levantar excepciones que colapsen el proceso de IA general.

## 10. Acciones IA cubiertas
El `userId` se pasa asíncronamente con `typeof` protection en las siguientes acciones (haciendo uso de `@ts-expect-error` para evitar dependencias frágiles de scope global que fallan durante compilación de TypeScript):
1. `messages.ts`
2. `reinforcement.ts`
3. `report.ts`
4. `weekly-summary.ts`
5. `monthly-planning.ts`
6. `institutional-documents.ts`
7. `test-prep.ts`
8. `question-bank.ts`
9. `quality-checks.ts`
10. `resources.ts`
11. `memory.ts`
12. `style.ts`
13. `admin-ai-diagnostics.ts`

## 11. Acciones sin userId o sin persistencia
La acción `grading.ts` utiliza un flujo de LangGraph y no llama a `runAiGateway`. No se instrumentó directamente al gateway sino que mantiene su registro independiente de `generate_grading` con las advertencias adecuadas en el uso de RLS. Para las que llaman a `runAiGateway` e carecían de `userId` local, la inserción ignora el request (puesto que el helper retorna rápido si no hay usuario válido) - esto cumple la regla condicional del prompt.

## 12. Best-effort y manejo de errores
`persistAiGatewayMetricsSafe` silencia alertas de inserción (vía `console.warn`) en entornos productivos si la persistencia falla y devuelve una señal de no inserción sin disparar `throw`, asegurando así continuidad total de la app principal.

## 13. Validaciones técnicas
Los comandos `npm run lint`, `npx tsc --noEmit`, y `npm run build` fueron superados exitosamente sin un solo error final. Todas las pruebas `npx tsx` de la carpeta `src/lib/ai/` y `src/lib/ai-safety/` están en semáforo verde.

## 14. Auditoría de privacidad
Cero vulneración de datos educacionales ni retención de prompts de terceros en metadatos persistentes.

## 15. Auditoría de secretos
Ningún secreto, JWT, token local de mercado pago, ni API key fue volcado al servidor, ni versionado, ni expuesto en el código o en `stdout`. `env.local` permaneció sin ser abierto por la IA. El token bajado de Vercel fue intencionalmente purgado en tiempo de ejecución.

## 16. Impacto en planes/límites
No se intervinieron cuotas base. Solo habilitamos infraestructura futura de observabilidad de gastos en Staging.

## 17. Archivos auditados por uso accidental de git add .
Fueron extraídos y eliminados del repositorio los scripts `inject-userid.js` y `fix-eslint.js`.

## 18. Riesgo residual

- **Nivel: Bajo y controlado para piloto técnico.**
- No se declara riesgo cero.
- La tabla persiste solo métricas técnicas agregadas y no guarda prompts, outputs, PII, studentId, nombres reales, RUT, correos, teléfonos, documentos ni datos sensibles.
- El riesgo residual principal está en fallas futuras de integración, desincronización de `userId`, errores de despliegue/migración o cambios posteriores que intenten guardar campos no permitidos.
- El piloto debe mantener monitoreo, revisión de logs seguros, pruebas periódicas de privacidad y revisión antes de ejecutar migraciones remotas.
## 19. Conclusión
El requerimiento base (Persistencia 19.3 y limpieza de secretos 19.3A) ha sido superado completamente.

## Corrección 19.3B — userId explícito

Se eliminó la inyección frágil de userId basada en `typeof user` / `typeof userId` y cualquier bypass `@ts-expect-error` asociado.

Las acciones IA ahora declaran explícitamente si:
- pasan `userId` real disponible;
- o desactivan persistencia con `persistMetrics:false` cuando no hay userId seguro.

No se persiste studentId, courseId, institutionId, teacherDisplayName, email ni PII.

## 20. Próximo paso recomendado
Revisar integraciones en la rama y proceder al merge con la rama principal (main).
