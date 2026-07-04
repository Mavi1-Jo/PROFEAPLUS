# PROMPT 18.22 — Provider Adapter Interface + Gemini adapter dry-run guard

## 1. Objetivo
El objetivo es crear una capa pura, tipada y testeable para la interfaz de adaptadores de proveedores de IA, un registro de adaptadores, y un esqueleto del adaptador de Gemini que opere estrictamente en modo dry-run/mock, bloqueando de manera segura cualquier ejecución real y sin importar SDKs de proveedores de IA.

## 2. Estado base
El orquestador de IA cuenta con contratos de operación, registro de proveedores y modelos, motor de políticas de nivel (Tier Policy Engine), evaluación de calidad y un motor de benchmark interno determinístico. Sin embargo, carecía de un límite claro para interactuar de forma segura con proveedores de IA.

## 3. Archivos creados
- `src/lib/ai-orchestration/provider-adapter-types.ts`
- `src/lib/ai-orchestration/provider-adapter-registry.ts`
- `src/lib/ai-orchestration/gemini-provider-adapter.ts`
- `src/lib/ai-orchestration/provider-adapter.test.ts`
- `docs/PROMPT_18_22_PROVIDER_ADAPTER_INTERFACE_GEMINI_DRY_RUN_REPORT.md`

## 4. Archivos modificados
- `src/lib/ai-orchestration/types.ts`
- `src/lib/ai-orchestration/index.ts`
- `src/lib/ai-orchestration/pipeline-runner.ts`
- `docs/CURRENT_PROJECT_STATUS.md`

## 5. Provider Adapter Interface

| Elemento | Estado |
|---|---|
| AiProviderAdapter | Creado |
| AiProviderAdapterInput | Creado |
| AiProviderAdapterResult | Creado |
| AiProviderAdapterDefinition | Creado |
| supportsRealExecution false | Cumplido |

## 6. Gemini Adapter Skeleton

| Elemento | Estado |
|---|---|
| provider google_gemini | Soportado |
| status available_mock_only | Soportado |
| dry_run permitido | Sí |
| mock permitido | Sí |
| real bloqueado | Sí |
| dryRun false bloqueado | Sí |
| sin SDK real | Cumplido |
| sin API key | Cumplido |
| sin env | Cumplido |

## 7. Provider Adapter Registry

| Función | Estado |
|---|---|
| listAiProviderAdapters | Implementado |
| getAiProviderAdapterDefinition | Implementado |
| getAiProviderAdapter | Implementado |
| executeAiProviderAdapter | Implementado |
| validateAiProviderAdapterRegistry | Implementado |

## 8. Integración interna

| Componente | Estado |
|---|---|
| Pipeline Runner dry-run | Integrado para Gemini |
| Provider Adapter dry-run boundary | Implementado |
| Quality Engine | No requiere cambio |
| Cost Estimator | No requiere cambio |
| Safe Telemetry | No requiere cambio |
| Product modules | No integrados |

## 9. No integración confirmada

| Área | Estado |
|---|---|
| Planificación mensual | No modificada |
| Mensajes | No modificada |
| Reportes | No modificada |
| Reforzamiento | No modificada |
| Weekly Summary | No modificada |
| Documentos institucionales | No modificada |
| Evaluaciones | No modificada |
| provider-gateway | No modificado |
| LangChain | No reemplazado |
| Billing/Checkout | No modificado |
| Admin UI | No modificada |
| Supabase writes | No implementados |

## 10. Seguridad y privacidad
El adaptador restringe cualquier posibilidad de realizar llamadas reales, no incluye SDKs y no tiene acceso a variables de entorno que podrían filtrar claves.

## 11. Qué NO se implementó
No se implementó la conexión real con Gemini, ni imports del SDK de Google. No hay acceso a `process.env`. No se integró en los flujos productivos de la aplicación.

## 12. Tests creados
La suite `provider-adapter.test.ts` prueba todos los casos de validación del registro y el comportamiento de aislamiento de ejecución y bloqueo del adaptador.

## 13. No integración con módulos productivos
El adaptador solo se invoca en el modo determinístico del orquestador (dry-run), por lo que no altera el comportamiento productivo actual basado en Langchain/Gateway.

## 14. Riesgos pendientes
Ninguno detectado por el momento, el límite de seguridad (boundary guard) está implementado correctamente.

## 15. Próximo paso recomendado
Proceder al Hito 18.23 para implementar de forma aislada el cliente real detrás de una bandera de configuración o entorno específica para pruebas de ejecución.
