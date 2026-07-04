# PROMPT 18.15 — AI Operation Contract + estructura base del Orchestrator

## 1. Objetivo
Establecer la estructura base del **AI Orchestrator**, definiendo sus tipos estrictos, los operation keys permitidos, y el contrato `AiSafeContextContract` y `AiOperationRequest`. Crear el stub seguro de `runAiOperation` que permita pruebas en modo dry-run sin realizar llamadas reales a los proveedores de IA ni modificar módulos productivos.

## 2. Estado base
El proyecto cuenta con Server Actions dispersos que invocan IA a través de wrappers y SDKs de terceros (GoogleGenAI, LangChain). El AI Safety Layer se ejecuta antes de estas llamadas, pero no existe un control unificado de políticas, facturación ni telemetría obligatoria.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-orchestration/index.ts` | Exportaciones públicas (Facade) del Orchestrator. |
| `src/lib/ai-orchestration/types.ts` | Interfaces y tipos estrictos de Tiers, Pipelines, Requests, y Traces. |
| `src/lib/ai-orchestration/operation-keys.ts` | Listado centralizado estricto de las operaciones soportadas (ej. `monthly_planning.generate_materials`). |
| `src/lib/ai-orchestration/operation-contract.ts` | Validadores de tipo Type-Guard para garantizar un request y un safe context libre de PII obvio. |
| `src/lib/ai-orchestration/run-ai-operation.ts` | Endpoint principal de orquestación. Actualmente bloqueado (stub/dry-run). |
| `src/lib/ai-orchestration/operation-contract.test.ts` | Pruebas unitarias para validar que el contrato filtra requests maliciosas o con PII. |
| `docs/PROMPT_18_15_AI_OPERATION_CONTRACT_ORCHESTRATOR_BASE_REPORT.md` | Este reporte de ejecución. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `docs/CURRENT_PROJECT_STATUS.md` | Se agregó el estado de finalización del hito 18.15. |

## 5. Qué se implementó
Se implementó la **base conceptual y de tipado** (Contratos, Tipos, y Validadores) y el **stub principal** (`runAiOperation`). Se ha validado la seguridad y limpieza del contrato, asegurando que bloquea llaves que representen datos PII como `studentId`, `rut`, `diagnosis`, entre otros, en las claves estructurales del context.

## 6. Qué NO se implementó
No se reemplazó LangChain, no se alteró `provider-gateway.ts`, ni se migró ninguna Server Action real. No se ha invocado a Gemini ni ningún LLM. Tampoco se crearon tablas ni migraciones de Supabase.

## 7. Contrato AiOperationRequest
Requiere explícitamente:
- `operationKey`
- `userTier`
- `safeContext`
- `teacherReviewRequired: true`

Acepta opcionalmente:
- `requestedMode`
- `metadata` (saneado, sin correos ni nombres).
- `dryRun` (booleano).

## 8. Contrato AiSafeContextContract
Asegura que la entrada haya pasado por el AI Safety Layer (`kind === "ai_safe_context"`). Exige un `summary` no vacío y bloquea claves que expongan información prohibida, como `rut` o diagnósticos médicos, protegiendo al estudiante.

## 9. Operation keys definidas
- `monthly_planning.analyze_document`
- `monthly_planning.generate_weeks`
- `monthly_planning.generate_materials`
- `monthly_planning.adjust_material`
- `reports.generate`
- `messages.generate`
- `weekly_summary.generate`
- `reinforcement.generate`
- `test_prep.suggest_blueprint`
- `test_prep.generate_document`
- `test_prep.adjust_document`
- `test_prep.regenerate_section`
- `test_prep.rebuild_answers`
- `institutional_documents.generate`
- `evaluations.generate`
- `evaluations.analyze_results`

## 10. Comportamiento de runAiOperation en 18.15
Sólo opera en modo validación de contrato y mock de telemetría.

## 11. Dry run
- `dryRun=true`: Devuelve un resultado `ok: true` con `trace` vacío y costos estimados en $0. No llama IA.
- `dryRun=false`: Lanza `AiOperationNotImplementedError` para evitar peticiones accidentales no facturadas en esta etapa.

## 12. Validaciones de seguridad
Se aplicaron validadores dinámicos que recorren los objetos estructurados y detienen la ejecución inmediatamente (lanzando `AiSafeContextContractError` o `AiOperationContractError`) si el desarrollador inyecta un campo prohibido (`studentId`, `email`, etc.). Los errores no exponen los datos originales por seguridad (se ha validado vía tests).

## 13. Tests creados
Se implementó `operation-contract.test.ts` que valida 15 casos, desde inyecciones de PII, campos vacíos, y el comportamiento core del stub y modo dry-run. Todos pasaron exitosamente.

## 14. No integración con módulos existentes
Ningún módulo existente (Planificación, Reportes, Mensajes, Evaluaciones, etc.) se modificó. Todo el esfuerzo se limitó al nuevo subdirectorio aislado `src/lib/ai-orchestration/`.

## 15. Riesgos pendientes
El validador de `structuredContext` sólo se fija en las "claves" (key names) para bloquear inyecciones, asumiendo que el "valor" puede ser un JSON arbitrario. La mayor responsabilidad de sanitizar los *valores* seguirá recayendo firmemente en el módulo AI Safety (vía los helpers ya existentes como `buildReportAiSafeContext`).

## 16. Próximo paso recomendado
Avanzar a **18.16 — Provider Registry + Model Registry + Alias Resolver** para conectar los modelos conceptuales a proveedores reales (Gemini, etc.) en el diseño del orquestador.
