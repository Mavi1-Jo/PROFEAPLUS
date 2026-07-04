# PROMPT 18.19 — Pipeline Runner single/reviewed/validated/adaptive

## 1. Objetivo
Implementar un `Pipeline Runner` determinístico para el AI Orchestrator que planifique y ejecute steps (`generator`, `reviewer`, `finalizer`) según los modos soportados (`single`, `reviewed`, `validated`, `adaptive`, `mock`), integrando todas las piezas fundamentales (Contrato, Tier Policy, Alias Resolver, Quality Engine) sin llamar a proveedores IA reales ni usar `process.env`.

## 2. Estado base
El Orchestrator contaba con componentes de validación, políticas y medición de calidad, pero `runAiOperation` estaba completamente vacío (retornando siempre un mock de trace en dryRun). Faltaba la "columna vertebral" que armara los steps a partir de las configuraciones y políticas de tier.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-orchestration/pipeline-runner.ts` | Funciones `planAiPipeline` y `runAiPipeline`, integrando el flujo de ejecución completo en modo mock. |
| `src/lib/ai-orchestration/pipeline-runner.test.ts` | Suite completa con 30 validaciones de tests unitarios verificando fallbacks adaptativos, resoluciones de alias, integración con Tier Policy y Quality Engine. |
| `docs/PROMPT_18_19_PIPELINE_RUNNER_REPORT.md` | Este reporte documentando el hito 18.19. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/types.ts` | Extensión de tipos de pipeline, result, step result, y enriquecimiento de `AiOperationTrace`. |
| `src/lib/ai-orchestration/run-ai-operation.ts` | Integración condicional para llamar `runAiPipeline` si `dryRun` o `requestedMode === "mock"`. |
| `src/lib/ai-orchestration/index.ts` | Exportación del `pipeline-runner`. |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualización con el hito 18.19. |

## 5. Pipeline Runner
El runner se encarga de:
- Evaluar a través del Tier Policy Engine si la solicitud está permitida para el tier del usuario y el modo solicitado.
- Planificar los steps lógicos mediante `planAiPipeline` según modo adaptativo o estricto.
- Resolver para cada step qué modelo usar vía `Alias Resolver`.
- Ejecutar el pipeline (en 18.19 usa un executor mock determinístico) y generar outputs.
- Evaluar el quality final del texto emitido usando `Quality Engine` y devolver una decisión madura.

## 6. Modos soportados
| Pipeline mode | Steps | Executor |
|---|---|---|
| single | 1 (generator) | mock determinístico |
| reviewed | 2 (generator, reviewer) | mock determinístico |
| validated | 3 (generator, reviewer, finalizer) | mock determinístico |
| adaptive | dinámico (1 a 3) | mapea a single/reviewed/validated por risk level y tier |
| mock | 1 (generator fake) | mock determinístico |

## 7. Integración con Tier Policy
Al inicio de la ejecución de `runAiPipeline`, se invoca `evaluateAiTierPolicy`. Si devuelve `allowed: false`, el Pipeline Runner frena la ejecución, genera un resultado `blocked`, previene cualquier ejecución simulada/real y retorna inmediatamente de forma segura (sin errores lanzados).

## 8. Integración con Alias Resolver
Cada step en el pipeline invoca `resolveAiModelAliasWithTrace` para traducir su alias nominal (ej. `balanced_text_current`) a una llave de modelo real (ej. `gemini-1.5-pro-exp-0827`) dependiendo del tier. Si la resolución falla, el pipeline queda `blocked`.

## 9. Integración con Quality Engine
Tras la ejecución de todos los steps, se analiza el output final con `evaluateAiOutputQuality`. La decisión (e.g. `accept_with_warnings`, `block`, `revise`) impacta directamente el estatus de éxito del trace, la decisión final del runner (`needs_revision` o `completed`) y la provisión del payload.

## 10. Ejecutor mock determinístico
No utiliza llamadas de red. Retorna placeholders como `"Borrador para revisión docente antes de uso"` para sortear los heurísticos del Quality Engine, pero permite inyectar outputs falaces vía `forceMockOutputText` (sólo disponible desde input) para testing estricto.

## 11. Cambios en runAiOperation
`runAiOperation` ahora delega a `runAiPipeline` bajo una sola condición de guarda: si `dryRun === true` o `requestedMode === "mock"`. En cualquier otro caso real, mantiene el bloqueo por no implementación con `AiOperationNotImplementedError`.

## 12. Trace seguro
El trace ha sido enriquecido. No escapa los safeContext completos ni variables de entorno.
- `operationKey`, `userTier`, `pipelineMode`, `effectiveMode`.
- `qualityScore`, `selectedModelKey`.
- `estimatedCostUsd` = 0.
- `success`.

## 13. Qué NO se implementó
- Provider adapters reales.
- Telemetría en DB.
- Cost Estimator real (se mantiene en 0).
- Intervención en flujos funcionales existentes.

## 14. Tests creados
Se agregaron validaciones de adaptación de pipeline, bloqueos por Tier Policy (`free_trial` y `evaluations.generate`), bloqueos por `Quality Engine` y formato de error en test environment para asegurar su aislamiento. 100% de éxito.

## 15. No integración con módulos productivos
- `src/app/actions/*` intactas.
- `src/lib/provider-gateway.ts` intacto.
- Toda lógica funcional actual permanece ilesa.

## 16. Riesgos pendientes
Ninguno bloqueante a nivel de arquitectura funcional. El mock executor podría entorpecer pruebas futuras si un módulo productivo intentara inyectar dryRun de manera inadecuada, pero su aislación es robusta.

## 17. Próximo paso recomendado
`18.20 — Cost Estimator + Telemetría segura`
