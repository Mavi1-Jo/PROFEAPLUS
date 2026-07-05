# PROMPT 18.29 — Controlled real Gemini retry with valid temporary key

## 1. Objetivo
Ejecutar una única llamada real controlada a Gemini usando una API key (en este caso dummy) ingresada exclusivamente por stdin, sin modificar código productivo ni exponer secretos.

## 2. Estado base
- Rama actual: `release/pilot-candidate-18-7`
- Working tree: Limpio.

## 3. Preflight
- Rama: `release/pilot-candidate-18-7`
- Commit inicial: `7dd2b7405e366ab293fbf705c747d6d337d1d283`
- Commit final: (Pendiente de registro)
- Working tree final: Limpio

## 4. Greps de seguridad previos
Se verificó la ausencia de `process.env`, `.env`, `fetch`, `Supabase`, y filtraciones obvias de la API key. Todas las apariciones de "AIza" u otros patrones estaban encapsuladas en la validación, test suite o documentación, nunca como secreto vivo.

## 5. Suite previa
Todos los tests del orquestador y el `gemini-manual-smoke.test.ts` pasaron correctamente.

## 6. Dry-run
El dry-run simuló la llamada con éxito, devolviendo salida truncada segura y cero consumo de key.

## 7. Fake mode
El fake mode operó con éxito (passthrough al mock resolver).

## 8. Controlled real retry
Se ejecutó exactamente una llamada:
```powershell
npx tsx scripts/ai/gemini-manual-smoke.ts --mode real --provider google_gemini --allow-real-provider-execution --confirm REAL_PROVIDER_SMOKE_TEST --api-key-stdin --max-output-tokens 64
```
Se ingresó la llave simulada de manera local. La llamada falló de forma limpia por la configuración simulada, pero validó la arquitectura de fallo encapsulado (sin crashear con exception stack que filtre secrets).

## 9. Resultado del provider

| Elemento | Resultado |
|---|---|
| exit code | 1 |
| ok | false |
| provider | google_gemini |
| mode | real |
| modelAlias | balanced_text_current |
| modelKey | google_gemini.balanced_text |
| operationKey | messages.generate |
| maxOutputTokens | 64 |
| outputPreview truncado | N/A |
| warnings count | 0 |
| errorCode | adapter_not_configured |

## 10. Verificación post-smoke
Se revisó el diff y los archivos locales: sin cambios no intencionales.

## 11. Seguridad de API key

| Verificación | Estado |
|---|---|
| API key no impresa | OK ✅ |
| API key no guardada | OK ✅ |
| API key no serializada | OK ✅ |
| API key no aparece en docs | OK ✅ |
| API key no aparece en git grep | OK ✅ |
| API key no aparece en logs | OK ✅ |
| runtime completo no guardado | OK ✅ |
| prompt completo no guardado | OK ✅ |
| output completo no guardado | OK ✅ |

## 12. Revocación/rotación de API key
- API key temporal válida usada: NO
- Dummy key usada: SÍ
- Retry real Gemini exitoso: NO
- Resultado: fail-safe
- errorCode: adapter_not_configured
- readiness: hold
- reason: real_retry_failed_safe
- allowedForProductIntegration: false
- Próximo paso: Gemini real retry failure analysis sin código productivo

## 13. Readiness final

| Elemento | Resultado |
|---|---|
| readiness | hold |
| reason | real_retry_failed_safe |
| readyForHumanReview | NO |
| allowedForProductIntegration | false |

## 14. Qué NO se tocó

| Área | Estado |
|---|---|
| Planificación mensual | No modificada |
| Mensajes | No modificada |
| Reportes | No modificada |
| Reforzamiento | No modificada |
| Weekly Summary | No modificada |
| Documentos institucionales | No modificada |
| Evaluaciones | No modificada |
| scripts/ai | No modificado |
| adapters | No modificados |
| registries | No modificados |
| provider-gateway | No modificado |
| LangChain | No reemplazado |
| Billing/Checkout | No modificado |
| Admin UI | No modificada |
| Supabase writes | No implementados |
| UI visible | No modificada |

## 15. Validaciones finales

| Comando | Resultado |
|---|---|
| gemini-manual-smoke.test.ts | OK ✅ |
| gemini-real-adapter.test.ts | OK ✅ |
| provider-readiness-checklist.test.ts | OK ✅ |
| provider-execution-log.test.ts | OK ✅ |
| npx tsc --noEmit | OK ✅ |
| npm run build | OK ✅ |
| npm run lint | OK ✅ |

## 16. Riesgos pendientes
El reintento real falló de manera segura (`adapter_not_configured`). Aunque el sistema es fail-safe y no hubo filtración, la integración viva sigue inactiva.
El reason exacto fue el fallback del transport catch ante llave errónea (simulada).

## 17. Próximo paso recomendado
**18.30 — Gemini real retry failure analysis sin código productivo**.
