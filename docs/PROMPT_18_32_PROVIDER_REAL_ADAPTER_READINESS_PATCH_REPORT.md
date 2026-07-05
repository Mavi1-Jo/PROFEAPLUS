# PROMPT 18.32 — Provider real adapter readiness patch sin ejecución real

## 1. Objetivo
Implementar un patch mínimo para que el adapter real de Gemini pueda clasificar errores seguros del proveedor, utilizando una taxonomía independiente del transport, sin exponer secretos ni ejecutar llamadas reales.

## 2. Estado base
- Readiness: hold
- Reason: real_retry_failed_safe
- allowedForProductIntegration: false
- Gemini real exitoso: NO
- API key temporal válida usada: NO

## 3. Archivos modificados
- `src/lib/ai-orchestration/types.ts`
- `src/lib/ai-orchestration/gemini-real-transport.ts`
- `src/lib/ai-orchestration/gemini-provider-adapter.ts`
- `src/lib/ai-orchestration/gemini-real-adapter.test.ts`
- `docs/CURRENT_PROJECT_STATUS.md`
- `docs/PROMPT_18_32_PROVIDER_REAL_ADAPTER_READINESS_PATCH_REPORT.md`

## 4. Taxonomía segura de errores
Se integraron en `AiProviderAdapterErrorCode` los siguientes códigos seguros:
- `invalid_api_key`
- `permission_denied`
- `quota_exceeded`
- `model_not_available`
- `safety_block`
- `empty_response`
- `sdk_error`

## 5. Cambios en transport
- Se creó la clase `GeminiTransportError` para propagar el `errorCode` seguro.
- Se implementó `classifyProviderError` que evalúa los atributos `status`, `code` y `message` de la excepción del SDK `@google/genai` y la convierte en uno de los códigos seguros, sin incluir el mensaje de error crudo ni stack traces filtrados.

## 6. Cambios en adapter
- Se capturó explícitamente el `GeminiTransportError` u objetos que sigan la estructura de error.
- Se lee la propiedad `errorCode` y se propaga en el objeto result seguro del adapter.
- Se tipó el fallback a `adapter_not_configured` cuando el error es desconocido.

## 7. Cambios en smoke script, si aplica
No fue necesario modificar el script `gemini-manual-smoke.ts` porque la implementación actual ya leía e imprimía `result.errorCode`.

## 8. Tests agregados/actualizados
Se agregó cobertura en `gemini-real-adapter.test.ts`:
- Unit tests sobre la taxonomía `classifyProviderError` simulando respuestas 401, 403, 429, 404, errores genéricos y de Safety.
- Integration test comprobando que si el `fakeTransport` arroja un error con `errorCode` seguro (ej. `quota_exceeded`), el Adapter lo preserva en su respuesta.

## 9. Seguridad de secretos
- No se agregó `process.env`.
- No se leyó `.env.local` ni `.env`.
- Las funciones de clasificación evitan loguear el stack original.
- Los tests verifican activamente la no filtración de llaves simuladas.

## 10. Qué NO se ejecutó
- No se ejecutó el proveedor real (Google Gemini).
- No se usó ninguna llave (ni dummy ni temporal).
- No se crearon migraciones.
- No se insertaron registros en Supabase (ni `ai_gateway_metrics`).

## 11. Qué NO se modificó
- Módulos productivos.
- `provider-gateway`
- `LangChain`
- UI de Billing o Admin.

## 12. Validaciones
| Comando | Resultado |
|---|---|
| `npx tsx src/lib/ai-orchestration/gemini-real-adapter.test.ts` | OK ✅ |
| `npx tsx scripts/ai/gemini-manual-smoke.test.ts` | OK ✅ |
| `npx tsx src/lib/ai-orchestration/provider-readiness-checklist.test.ts` | OK ✅ |
| `npx tsx src/lib/ai-orchestration/provider-execution-log.test.ts` | OK ✅ |
| `npx tsc --noEmit` | OK ✅ |
| `npm run lint` | OK ✅ (Exit code 0) |
| `npm run build` | OK ✅ |

## 13. Estado final
- Gemini real ejecutado en 18.32: NO
- API key usada en 18.32: NO
- Readiness: hold
- Reason: real_retry_failed_safe
- allowedForProductIntegration: false

## 14. Próximo paso recomendado
18.33 — Controlled real provider retry with verified valid key
