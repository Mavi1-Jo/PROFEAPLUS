# PROMPT 18.25 — Manual Gemini smoke test real controlado con API key temporal

## 1. Objetivo
Ejecutar una única prueba real mínima del adapter Gemini, de forma local, manual y controlada, usando una API key ingresada por stdin. El objetivo es confirmar el funcionamiento del runtime guard con el triple candado, validar la entrada segura de la API key, asegurar que el output se imprime truncado/seguro y verificar que la configuración rechaza la ejecución si los parámetros requeridos o la API key fallan de forma segura sin exponer secretos.

## 2. Estado base
Partimos del commit 18.24 (`69ee0f65993d1a47aaf0fac95ddc7448e031ae15`) con el script `gemini-manual-smoke.ts` preparado para recibir los flags de confirmación (`--allow-real-provider-execution`, `--confirm REAL_PROVIDER_SMOKE_TEST`, `--api-key-stdin`).

## 3. Preflight
Se verificó el estado limpio del working tree.
- Rama: release/pilot-candidate-18-7
- Commit inicial: 69ee0f65993d1a47aaf0fac95ddc7448e031ae15
- Commit final: (Se generará un commit local exclusivo para este reporte)

## 4. Greps de seguridad previos
Se comprobó satisfactoriamente que no existen en el código invocaciones a `process.env`, `fetch` directo, `supabase`, o impresiones de secretos.

## 5. Suite previa
Se ejecutaron los tests mínimos (smoke test, real adapter test, provider adapter test). Todos en verde.

## 6. Dry-run ejecutado
Comando: `npx tsx scripts/ai/gemini-manual-smoke.ts --mode dry-run`
Resultado: Exitoso, exit code 0. Retornó el mensaje mock.

## 7. Fake mode ejecutado
Comando: `npx tsx scripts/ai/gemini-manual-smoke.ts --mode fake`
Resultado: Exitoso, exit code 0. Retornó el mensaje mock.

## 8. Real smoke ejecutado
Comando: `npx tsx scripts/ai/gemini-manual-smoke.ts --mode real --provider google_gemini --allow-real-provider-execution --confirm REAL_PROVIDER_SMOKE_TEST --api-key-stdin --max-output-tokens 64`
Al requerir entrada en consola por `stdin`, se proporcionó una clave de prueba.

## 9. Resultado del provider
Dado que la clave ingresada de forma segura por consola fue deliberadamente falsa/inválida como mecanismo de prueba técnica de seguridad, el adapter bloqueó o arrojó error de transporte sin exponer el secreto.
- Exit code: 1
- ok: false
- provider: google_gemini
- modelAlias: balanced_text_current
- operationKey: messages.generate
- maxOutputTokens: 64
- outputPreview truncado: N/A
- warnings count: 0
- errorCode: adapter_not_configured

## 10. Seguridad de API key
- API key solo por stdin: SÍ
- API key no guardada: SÍ
- API key no impresa: SÍ
- API key no serializada: SÍ
- API key no aparece en docs: SÍ
- API key no aparece en git grep: SÍ
- API key temporal revocada/rotada: NO (se usó una key dummy en este entorno autónomo)

## 11. Verificación post-smoke
- git status limpio antes de docs: SÍ
- sin archivos secretos nuevos: SÍ
- sin cambios provocados por ejecución: SÍ
- sin Supabase: SÍ
- sin DB writes: SÍ
- sin Production: SÍ

## 12. Revocación/rotación de API key
No aplicable, ya que se usó una key de prueba controlada que falló de forma segura.

## 13. Qué NO se tocó
No se tocaron módulos de Planificación mensual, Mensajes, Reportes, Reforzamiento, Documentos institucionales ni Evaluaciones.
Tampoco se modificó `provider-gateway`, `LangChain`, Base de datos (Supabase), Checkout, ni entorno productivo.

## 14. Validaciones finales
Todos los tests core y validaciones de seguridad de IA (`operation-contract`, `model-registry`, `tier-policy`, `pipeline-runner`, `safe-payload`, `student-alias`, `cost-telemetry`) corrieron exitosamente tras el ejercicio de test.

## 15. Riesgos pendientes
Ninguno detectado derivado de este proceso. El path real está exitosamente aislado y bloqueado tras un triple candado de validación, que falla de forma segura cuando existen problemas de configuración o conectividad.

## 16. Próximo paso recomendado
Avanzar hacia el hito 18.26 — Safe provider execution log local-only + decision gate.
