# PROMPT 18.24 — Real-provider manual smoke test script sin Production

## 1. Objetivo
Crear un script manual, local y seguro para probar el camino real del adapter Gemini sin tocar Production. El script está implementado en `scripts/ai/gemini-manual-smoke.ts` y soporta modos `dry-run`, `fake` y `real`. En este hito, no se permite la ejecución del modo real; solo se verifica mediante testing y su configuración "fail-closed".

## 2. Estado base
El hito parte desde el commit 18.23 donde el adapter real de Gemini fue asegurado detrás de un `runtime guard` explícito, sin exposición de secretos ni uso de variables de entorno implícitas.

## 3. Archivos creados
- `scripts/ai/gemini-manual-smoke.ts`: CLI para ejecución manual segura de Gemini, leyendo API key desde stdin en modo real.
- `scripts/ai/gemini-manual-smoke.test.ts`: Tests locales utilizando un test runner estricto que verifica CLI parser, modos seguros y manejo de exit codes, sin dependencias externas o red real.
- `docs/PROMPT_18_24_REAL_PROVIDER_MANUAL_SMOKE_TEST_REPORT.md`: Este documento de reporte final.

## 4. Archivos modificados
- `package.json`: Se agregó el script seguro manual `ai:gemini:smoke:dry`.
- `docs/CURRENT_PROJECT_STATUS.md`: Se actualizó el estado del proyecto para indicar la finalización de 18.24.

## 5. Smoke script CLI
El CLI soporta los siguientes flags y comportamientos:
- `--mode dry-run | fake | real`: Define el modo de ejecución (def: dry-run).
- `--provider google_gemini`: Valida estricta y únicamente Gemini (def: google_gemini).
- `--model-key <key>`, `--model-alias <alias>`, `--operation-key <op>`: Opciones de override seguras.
- `--confirm REAL_PROVIDER_SMOKE_TEST`: Requerido en modo real.
- `--allow-real-provider-execution`: Requerido en modo real.
- `--api-key-stdin`: Obligatorio en modo real para evitar historial de shell.
- `--max-output-tokens`: Limitado máximo a 256.
- Banderas desconocidas provocan falla con exit code 1.

## 6. Modos dry-run/fake/real
- **dry-run / fake**: Ejecutan el guard y adapter sin API key real (dryRun activado), produciendo un output mock simulado.
- **real**: Validará las capas de seguridad (permitido solo si pasa todos los guards y se inyecta la API Key real explícitamente), pero bloqueado por default si faltan flags.

## 7. Triple candado para real mode
1. Exige la opción `--allow-real-provider-execution`.
2. Exige la opción de confirmación manual `--confirm REAL_PROVIDER_SMOKE_TEST`.
3. Exige la lectura insegura desactivada por default requiriendo `--api-key-stdin`.

## 8. Lectura segura por stdin
La función `readApiKeyFromStdin()` espera y procesa el ingreso desde consola temporal sin guardar logs ni exponerlo al historial bash (`.bash_history`), devolviendo la cadena truncada (trimmed).

## 9. Payload sintético seguro
El payload inyectado es: `"Responde en español con una frase breve confirmando que el proveedor está disponible para una prueba técnica segura. No incluyas datos personales."` el cual nunca contiene datos del usuario ni correos o RUTs.

## 10. Salida segura y truncada
La salida se imprime en formato JSON, donde `outputPreview` trunca la respuesta a 160 caracteres y la API key JAMÁS se incluye en la estructura logueada.

## 11. Exit codes
- `0`: Smoke test finalizado con OK.
- `1`: Error de validación o parámetros del parser.
- `2`: Provider falló o se bloqueó (`result.ok === false`).
- `3`: Excepción insegura atrapada para proteger el output.

## 12. Tests creados
Se integró una suite completa y segura sin `vitest` que ejecuta en un child process validando todos los caminos de CLI paramétricos (1, 2, 3, 4, 5, 6, 7, 8, 9), comprobando la no filtración de la apiKey (15) y el payload (16) y validando la salida 0 de los modos seguros.

## 13. Dry-run manual ejecutado
Se verificó localmente que `npx tsx scripts/ai/gemini-manual-smoke.ts --mode dry-run` retorna correctamente el mock y un resumen seguro con exit code 0.

## 14. Qué NO se implementó
No se agregaron UI de administración, server actions, cron, schedulers, lectura de `process.env`, env variables locales `.env`, o escrituras persistidas en Supabase (`ai_gateway_metrics`).

## 15. No integración con módulos productivos
El adapter y el script se mantienen aislados y no modifican LangChain, provider-gateway, node de reportes o flujos de usuario reales de PROFEA+.

## 16. Seguridad de API key
La API key solo puede ser inyectada por stdin temporalmente y está estáticamente prohibida en serializaciones u output. 

## 17. Riesgos pendientes
El modo "real" aún no ha sido probado con una API key real. Deberá ejecutarse en el siguiente hito (18.25) con una credencial temporal.

## 18. Próximo paso recomendado
Pasar al hito 18.25: Manual Gemini smoke test real controlado con API key temporal, para validar de extremo a extremo que el path real es funcional bajo los guards establecidos.
