# PROMPT 18.30 — Gemini real retry failure analysis sin código productivo

## 1. Objetivo
Analizar documentalmente por qué el intento controlado de 18.29 falló con `adapter_not_configured` sin modificar código productivo y sin ejecutar nuevamente Gemini real, concluyendo con una matriz de causa raíz y un paso seguro recomendado.

## 2. Estado base
- Rama: `release/pilot-candidate-18-7`
- Commit inicial: `c34ac8c0e0c536feb1f9dabe0ff27349acda6ddc`

## 3. Evidencia heredada de 18.29
- 18.29 no usó API key temporal válida.
- 18.29 usó dummy key.
- Hubo 1 intento real-mode controlado (con dummy key).
- No hubo segunda llamada.
- Exit code: 1.
- ok: false.
- errorCode: `adapter_not_configured`.
- No hubo secret leak.
- Readiness: hold.
- Reason: `real_retry_failed_safe`.
- allowedForProductIntegration: false.
- 18.29C corrigió lint en test y no ejecutó Gemini real.

## 4. Smoke script analysis
- `scripts/ai/gemini-manual-smoke.ts` parsea `--mode real` correctamente si se incluyen los flags de seguridad correspondientes (`--allow-real-provider-execution`, `--confirm REAL_PROVIDER_SMOKE_TEST`, `--api-key-stdin`).
- Lee la llave temporal por stdin bloqueando su persistencia en el log de ejecución u otras configuraciones.
- Crea el request y lo envía a la interfaz del Adapter.
- Maneja correctamente el error reportando el error code `adapter_not_configured` y el status exitoso sin interrupción asincrónica, resultando en un final ordenado.

## 5. Runtime guard analysis
- `src/lib/ai-orchestration/gemini-runtime-guard.ts` verifica las condiciones estrictas y previene fugas en el payload evaluando un objeto del tipo `AiProviderRealExecutionRuntime`.
- Requiere `google_gemini`, `apiKey`, `authorizationReason`, `authorizedBy`, y un timestamp (`requestedAt`) válido.
- En caso de fallar cualquiera de estas reglas, retornaría explícitamente `real_execution_blocked`, NO `adapter_not_configured`. Esto indica que el flujo avanzó exitosamente el guard y llegó al adapter real.

## 6. Gemini provider adapter analysis
- `src/lib/ai-orchestration/gemini-provider-adapter.ts` declara `supportsRealExecution: false` en su interfaz base como skeleton, pero anula esta limitación internamente al ser invocado, comportándose efectivamente como `supportsRealExecution: true`.
- Valida los alias permitidos.
- Si está en `mode: "real"`, invoca al `GeminiRealTransport`.
- Captura cualquier excepción de ese layer (transport) y la retorna silenciando stack traces como el genérico: `adapter_not_configured`.
- Conclusión: el fallo del adapter no viene de un bloqueo en el adapter per-se, sino de un catch en la respuesta del transporte.

## 7. Gemini real transport analysis
- `src/lib/ai-orchestration/gemini-real-transport.ts` encapsula el consumo del SDK de Google `@google/genai`.
- Instancia el SDK usando estrictamente la llave ingresada.
- Formatea de forma segura el payload e invoca el LLM.
- Atrapa cualquier error (como una llave API inválida) en una sentencia `try/catch` y arroja explícitamente una falla atrapada por el adapter en nivel superior.
- Dado que el script invocó esto y el guard pasó exitosamente la verificación con la llave "dummy_temporary", este endpoint falló debido a una credencial inválida al validar con el proveedor o intentar iniciar el cliente de `@google/genai`.

## 8. Provider adapter registry analysis
- Registra `createGeminiProviderAdapter()` correctamente en memoria para `google_gemini`.
- No introduce un estado restrictivo forzado a "mock-only" más allá del modelado. El transport puede ser sobreescrito o provisto para permitir el request.
- Registry analysis no explica el errorCode.

## 9. Provider/model registry and alias analysis
- Provider `google_gemini` tiene `enabled: true`.
- Los modelos reales tienen `enabled: false`. Sin embargo, el adapter no evalúa `enabled: false` del registry; el adapter verifica que el modelo figure en su propio array de `supportedModelKeys`.
- Esto descarta el bloqueo por registry `enabled: false` como la causa fundamental del errorCode.

## 10. Decision/readiness gate analysis
- Registran el fallo `adapter_not_configured` pero evalúan el histórico y observan que se ingresó una Dummy key en lugar de un acceso real validado.
- El `status` se mantiene en `hold` con razón `real_retry_failed_safe`.
- Se requiere exitosamente un real retry con key comprobable para sobrepasar `ready_for_human_review`.

## 11. Root cause matrix

| Hipótesis | Evidencia | Probabilidad | Riesgo | Acción futura segura |
|---|---|---|---|---|
| Adapter real no habilitado | Adapter pasa guards y llama a Transport | Baja | N/A | N/A |
| Provider registry mock/dry-run only | Adapter expone `realExecution: true` a nivel de invocación manual | Baja | N/A | N/A |
| Model alias apunta a modelo disabled | Adapter no verifica `enabled: false` | Baja | N/A | N/A |
| Runtime guard bloqueó la ejecución | Guard arrojaría `real_execution_blocked`, no `adapter_not_configured` | Baja | N/A | N/A |
| Transport no fue invocado | Flujo catch confirma fallo SDK | Baja | N/A | N/A |
| Dummy key causó fallo esperado | Transport atrapa y emite fallo si inicialización falla por llave inútil | Alta | Mínimo | Retry con key válida |
| SDK/API shape incompatible | Improbable dada estructura @google/genai estándar | Baja | N/A | N/A |
| Falta key válida | Key usada fue dummy | Alta | Mínimo | Retry con key válida |

## 12. Diagnóstico final
- **Diagnóstico final: adapter_not_configured fue un bloqueo esperado por diseño.** El sistema protegió el hilo interceptando el fallo en el bloque SDK debido al uso exclusivo de la llave provista "dummy_temporary". No hay indicios de fallos arquitectónicos en el flujo del pipeline real.
- Confianza: Alta.
- Readiness se mantiene: hold.
- Reason se mantiene: real_retry_failed_safe.
- allowedForProductIntegration: false.

## 13. Qué NO se ejecutó
- No se ejecutó Gemini real.
- No se usó API key real ni mockeada (este hito es análisis puro).
- Ningún test generó peticiones a redes externas.

## 14. Qué NO se modificó
- Scripts (ej. `gemini-manual-smoke.ts`).
- Adapters (ej. `gemini-provider-adapter.ts`).
- Registries.
- Provider gateway.
- LangChain / Código productivo en general.

## 15. Seguridad
- API key usada en 18.30: NO
- API key en docs/git grep/logs: NO (cero leaks).
- .env.local leído: NO
- .env leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Migraciones ejecutadas: NO
- MercadoPago tocado: NO
- Production tocada: NO
- Push realizado: NO

## 16. Validaciones
| Comando | Resultado |
|---|---|
| gemini-manual-smoke.test.ts | OK ✅ |
| gemini-real-adapter.test.ts | OK ✅ |
| provider-readiness-checklist.test.ts | OK ✅ |
| provider-execution-log.test.ts | OK ✅ |
| npx tsc --noEmit | OK ✅ |
| npm run lint | OK ✅ |
| npm run build | OK ✅ |

## 17. Estado final
- Retry real Gemini exitoso: NO
- Nueva llamada real Gemini en 18.30: NO
- API key usada en 18.30: NO
- Readiness: hold
- Reason: real_retry_failed_safe
- allowedForProductIntegration: false

## 18. Próximo paso recomendado
18.31 — Gemini real adapter readiness patch plan sin ejecución real
