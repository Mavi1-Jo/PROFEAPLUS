# PROMPT 18.20 — Cost Estimator + Telemetría segura

## 1. Objetivo
Crear una capa pura, tipada y testeable para la estimación de costos y generación de telemetría segura dentro del AI Orchestrator, sin persistir todavía en base de datos ni emitir métricas reales (no-op recorder).

## 2. Estado base
El orquestador de AI ya contaba con contratos de operaciones, registry de modelos, políticas de niveles (Tier Policy Engine) y evaluación de calidad, corriendo sobre un Pipeline Runner simulado (mock/dry-run). Sin embargo, faltaba calcular costos, tokens y recolectar telemetría.

## 3. Archivos creados
- `src/lib/ai-orchestration/cost-estimator.ts`
- `src/lib/ai-orchestration/safe-telemetry.ts`
- `src/lib/ai-orchestration/cost-telemetry.test.ts`
- `docs/PROMPT_18_20_COST_ESTIMATOR_SAFE_TELEMETRY_REPORT.md`

## 4. Archivos modificados
- `src/lib/ai-orchestration/types.ts`: Se agregaron las interfaces requeridas para la telemetría, eventos y estimaciones.
- `src/lib/ai-orchestration/pipeline-runner.ts`: Se integró la construcción de eventos y el cálculo de costos en el trace.
- `src/lib/ai-orchestration/index.ts`: Se exportaron los módulos.
- `docs/CURRENT_PROJECT_STATUS.md`: Se actualizó el roadmap y el estado.

## 5. Cost Estimator
Implementado de forma determinística en `cost-estimator.ts`. No realiza peticiones de red ni se integra a la API. Todo corre en memoria usando el registry local.

## 6. Estimación de tokens
`estimateTokensFromText` calcula basándose en un token cada 4 caracteres, devolviendo mínimo 1 para textos no vacíos y 0 para vacíos.
`estimateTokensFromPayload` serializa objetos en JSON omitiendo de forma segura funciones para el cálculo.

## 7. Estimación de costo por step
`estimateAiStepCost` extrae los precios `inputCostUsdPer1M` y `outputCostUsdPer1M` del Model Registry, calculando el costo fraccional para los tokens estimados del input/output del step individual.

## 8. Estimación de costo por pipeline
`estimateAiPipelineCost` acumula tokens y costo total de todos los steps del pipeline, lo compara con el `maxEstimatedCostUsd` del tier activo, y emite un warning local `withinTierLimit = false` en caso de excederse.

## 9. Costo por salida aceptada
`calculateCostPerAcceptedOutput` maneja división segura (sin NaN, ni Infinity) para ponderar cuantas regeneraciones requiere el pipeline hasta ser aceptado (o no) por el usuario.

## 10. Safe Telemetry Builder
Implementado en `safe-telemetry.ts` para ensamblar `AiSafeTelemetryEvent` a partir de un input seguro, estandarizando formato.

## 11. Hash seguro
`createStableTelemetryHash` usa `crypto.createHash('sha256')` para codificar los prompts y outputs antes del log para observabilidad, evitando incluir el texto explícito sensible y protegiendo el PII. 

## 12. Sanitización de metadata
`sanitizeTelemetryMetadata` filtra cualquier key que parezca contener PII (`email`, `rut`, `phone`, `prompt`, `document`, etc.), elimina objectos anidados complejos y trunca strings que superan los 500 caracteres, permitiendo solo la trazabilidad estructural (como booleanos o contadores).

## 13. No-op recorder
`recordAiTelemetryNoop` ha sido creado como placeholder seguro. Al ser llamado con un evento, devuelve un promise sin ejecutar lógica IO, para integrarse suavemente con un DB writer a futuro.

## 14. Integración con Pipeline Runner
En `pipeline-runner.ts` se calculan los mock-tokens (100 in, 150 out) en `runAiPipeline`, luego se llama al estimator, construyendo un listado de eventos (`ai_operation_started`, `step_completed`, `quality_evaluated`, `completed`/`blocked`) y almacenándolo en el array `telemetryEvents` del `AiOperationTrace` (el cual queda adjunto al result final pero no es insertado a base de datos).

## 15. Qué NO se implementó
No se llamaron modelos de IA reales, no se leyeron secretos `.env`, no se hizo uso de Supabase Client ni se escribieron eventos reales en `ai_gateway_metrics`. No se modificaron los Server Actions productivos, ni LangChain, ni Billing, ni módulos de UI.

## 16. Tests creados
Toda la lógica cuenta con cobertura extrema en `cost-telemetry.test.ts` (35 casos verificados: costos, sanitización, bloqueos de metadata, cálculo determinístico y comportamiento sin DB). 

## 17. No integración con módulos productivos
Módulos productivos como Planificación mensual, Reforzamiento, o Preparación de pruebas no importan ni invocan esta nueva telemetría. Continúan utilizando los fallbacks legacy estables.

## 18. Riesgos pendientes
El costo estimado mock es estático (100in/150out tokens) por step. Al conectarlo a inputs/outputs reales, el volumen de tokens generará costos reales que pueden impactar rápidamente si no se aplican hard-limits en `TierPolicy`.

## 19. Próximo paso recomendado
El siguiente paso natural (18.21 — Benchmark interno + evaluación mensual de modelos) para evaluar qué modelo brinda el mejor performance antes de conectar los Provider Adapters reales con el Pipeline Runner.
