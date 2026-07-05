# PROMPT 18.28 — Real Gemini retry troubleshooting checklist sin código productivo

## 1. Objetivo
Crear una checklist técnica de troubleshooting para preparar un futuro retry real de Gemini sin modificar código productivo ni ejecutar el proveedor real, asegurando un entorno predecible y seguro.

## 2. Estado base
- Rama actual: `release/pilot-candidate-18-7`
- Último commit base (antes de 18.28): `512276e1bde8bdb629fda105a145750e2f7844ac`
- Working tree base: limpio.
- Código productivo: Inalterado y no integrado a Gemini.

## 3. Estado heredado 18.25 / 18.26 / 18.27
- **18.25 real Gemini smoke confirmado**: NO
- **18.25 dummy key usada**: SÍ
- **18.25 fail-safe validado**: SÍ
- **18.26 decision**: hold
- **18.26 reason**: dummy_key_only
- **18.27 route**: A
- **18.27 readiness**: hold
- **18.27 reason**: real_retry_not_attempted
- **allowedForProductIntegration**: false

## 4. Smoke script actual
- Ubicación: `scripts/ai/gemini-manual-smoke.ts`
- Modos soportados: `dry-run`, `fake`, `real`.
- `real` exige: `--allow-real-provider-execution`, `--confirm REAL_PROVIDER_SMOKE_TEST`, `--api-key-stdin`.
- API key se recibe explícitamente por `stdin`.
- NO se permite API key por flag visible.
- `maxOutputTokens` debe ser <= 256.
- Salida (outputText) se trunca a 160 caracteres en consola.
- Controla `exit code` de forma estricta (0=ok, 1=invalid params, 2=result not ok, 3=exception).

## 5. Gemini runtime guard actual
- Ubicación: `src/lib/ai-orchestration/gemini-runtime-guard.ts`
- Validación de que `runtime` existe si `executionMode === "real"`.
- Validación de `allowRealProviderExecution === true`.
- Validación de `provider === "google_gemini"`.
- Validación de que la API key en runtime no sea vacía.
- Validación de `authorizedBy` y `authorizationReason` no vacíos.
- Validación de que `requestedAt` sea una fecha válida ISO.
- Posee verificador anti-secret-leak pasivo: `assertNoProviderSecretLeak`.

## 6. Gemini real transport actual
- Ubicación: `src/lib/ai-orchestration/gemini-real-transport.ts`
- Usa import dinámico de `@google/genai`.
- NO hay top-level client inicializado en global.
- NO usa fetch directo en el adapter.
- NO usa `process.env`.
- Catch del error sin hacer `throw originalError` para evitar exponer llaves en stack traces, lanzando en su lugar "Adapter execution failed during real transport call. Check configuration."

## 7. Provider/model registry actual
- Provider a usar: `google_gemini` (`enabled: true`).
- Alias a usar: `balanced_text_current` o específico por `scripts/ai/gemini-manual-smoke.ts`.
- ModelKey a usar (por defecto fallback): `google_gemini.balanced_text`.
- Provider models reales (`google_gemini.balanced_text`, `google_gemini.budget_text`) están **`enabled: false`** en `model-registry.ts` previniendo resolución productiva accidental.
- El registry mock `mock.balanced_text` permanece activo por defecto.
- El smoke script hace by-pass parcial al registry productivo al setear sus variables locales en la simulación, pero la resolución automática general en pipeline bloquearía real models.

## 8. Posibles causas de fallo del retry real

| Categoría | Documentada (Síntoma / Acción segura) |
|---|---|
| 1. API key inválida | Error genérico de adapter fallido. Acción segura: Verificar key por canal separado y retry con dummy key para confirmación. Reintento manual. |
| 2. permisos/API habilitada | "Adapter execution failed". El Google Cloud Project asociado puede no tener Generative Language API habilitada. |
| 3. restricciones key | Bloqueo si IP o origin restrictivo está activo. No aplicará a local shell a menos que sea key restringida. |
| 4. billing/quota | Cuota excedida fallará silenciosamente según transport catch. Retry posible el mes/hora siguiente. |
| 5. modelo no disponible | `google_gemini.balanced_text` o el mapping que se hace en transport quitando `google_gemini.` falla. |
| 6. SDK incompatible | Excepción "cannot import @google/genai". Verificar `package.json` vs Node version local. |
| 7. request shape | Parámetros desactualizados en @google/genai si hubo breaking changes. |
| 8. output parsing | Cambio de estructura en `response.text`. Provider adapter mockearía vacío o catch. |
| 9. runtime guard | Error seguro con `errorCode: real_execution_blocked`. Verifique hora del sistema y configuraciones. |
| 10. red/proxy/firewall | Timeout o error ECONNREFUSED. Configurar variables locales HTTP_PROXY temporalmente o reintentar sin proxy. |
| 11. rate limit | Error 429 encapsulado. Esperar y reintentar en 15 min. |
| 12. safety block | Provider devuelve texto bloqueado o nulo por input prompt trigger. Probar input neutral. |

## 9. Checklist previa al próximo retry real

- Confirmar que se usará una **API key temporal** (revocada tras el intento).
- Confirmar que la API key será **revocada/rotada después**.
- Confirmar que **NO** se pegará API key en chat, docs o commit.
- Confirmar que **NO** se usará `.env` ni `process.env`.
- Confirmar el uso exclusivo del flag `--api-key-stdin` en el script.
- Ejecutar primero el modo **`dry-run`**.
- Ejecutar primero el modo **`fake`**.
- El modo **`real`** se ejecutará una sola vez.
- Confirmar el límite `--max-output-tokens 64` o menor.
- El `outputPreview` debe ser truncado por diseño del script.
- **NO** se guardará output ni runtime completo con la key viva en disco.
- **NO** se integrará productivamente a la app.
- Confirmar que el working tree (git status) esté limpio antes y después del intento.
- Si falla, no hay reintento automatizado sin análisis humano previo.

## 10. Comando futuro permitido

```powershell
npx tsx scripts/ai/gemini-manual-smoke.ts --mode real --provider google_gemini --allow-real-provider-execution --confirm REAL_PROVIDER_SMOKE_TEST --api-key-stdin --max-output-tokens 64
```

| Elemento | Estado |
|---|---|
| usa `--api-key-stdin` | OBLIGATORIO |
| no usa `.env` | OBLIGATORIO |
| no usa `process.env` | OBLIGATORIO |
| no pone API key en CLI | OBLIGATORIO |
| `maxOutputTokens <= 64` | OBLIGATORIO |
| una sola llamada real | OBLIGATORIO |

## 11. Matriz de decisión posterior al retry

| Resultado futuro | Decisión |
|---|---|
| retry no ejecutado | readiness = hold, reason = real_retry_not_attempted |
| retry fallido seguro | readiness = hold, reason = real_retry_failed_safe |
| retry exitoso sin leaks | readiness = ready_for_human_review, reason = human_review_required, allowedForProductIntegration = false |
| secret leak | readiness = blocked, reason = secret_safety_failed |
| Production/DB/Supabase tocado | readiness = blocked, reason = production_safety_failed |

## 12. Seguridad de secretos
- `.env.local` leído: NO
- `.env` leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Migraciones ejecutadas: NO
- MercadoPago tocado: NO
- Production tocada: NO
- Push realizado: NO

## 13. Qué NO se ejecutó
- No se ejecutó OpenAI.
- No se ejecutó DeepSeek.
- No se ejecutó Anthropic.
- No se ejecutó Gemini real.

## 14. Qué NO se modificó
- Código productivo de `src/app`, `src/components`.
- Código de orquestación (providers, pipelines).
- `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`.
- `provider-gateway.ts` ni `LangChain`.
- `supabase/migrations`.

## 15. Validaciones ejecutadas
Todas las pruebas obligatorias sin red pasaron sobre el código base sin modificar:
- `gemini-manual-smoke.test.ts`
- `gemini-real-adapter.test.ts`
- `provider-readiness-checklist.test.ts`
- `provider-execution-log.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- `npm run lint`

## 16. Estado final
- retry real ejecutado: NO
- llamadas reales Gemini: 0
- readiness: hold
- reason: real_retry_not_attempted
- allowedForProductIntegration: false

## 17. Próximo paso recomendado
**18.29 — Controlled real Gemini retry with valid temporary key**, para ejecutar de manera efímera el comando estipulado inyectando la llave manualmente bajo `stdin`.
