# PROMPT 18.31 — Gemini real adapter readiness patch plan sin ejecución real

## 1. Objetivo
Crear un plan técnico de patch para preparar el Gemini real adapter para un futuro retry real seguro, documentando qué archivos serán afectados, la taxonomía de errores a introducir y los mecanismos de seguridad, **sin implementar el código todavía**.

## 2. Estado base
- Rama: `release/pilot-candidate-18-7`
- Commit inicial: `f5490aec4e292cf9beaab84885e9bfef6358e6f4`

## 3. Evidencia heredada de 18.29 y 18.30
- 18.29 no usó API key temporal válida.
- 18.29 usó dummy key.
- Hubo 1 intento real-mode con dummy key.
- No hubo segunda llamada real.
- Exit code heredado: 1.
- ok heredado: false.
- errorCode heredado: `adapter_not_configured`.
- 18.30 diagnosticó el fallo como bloqueo esperado por diseño al capturar el SDK una key inútil.
- Readiness se mantiene `hold`.
- Reason se mantiene `real_retry_failed_safe`.
- `allowedForProductIntegration` se mantiene `false`.

## 4. Flujo actual Gemini real
- **Entrada de API key:** `scripts/ai/gemini-manual-smoke.ts` recibe por stdin y delega a la configuración del runtime de adapter.
- **Autorización:** `src/lib/ai-orchestration/gemini-runtime-guard.ts` valida el runtime exhaustivamente (timestamp, variables estrictas) y permite modo real si pasa.
- **Decisión del adapter:** `src/lib/ai-orchestration/gemini-provider-adapter.ts` sobrescribe dinámicamente el dry-run only de la interfaz base e inicializa el real transport si pasa el guard.
- **Transport invocando SDK:** `src/lib/ai-orchestration/gemini-real-transport.ts` usa `@google/genai` con `ai.models.generateContent()`.
- **Errores:** El transport atrapa cualquier fallo del SDK y arroja un error genérico ("Check configuration"). El adapter atrapa eso y emite de forma estática `adapter_not_configured` para silenciar stack traces y leaks.
- **Sanitización:** Todo recae en el wrapper local-only (`provider-execution-log.test.ts` y script summary) sin exponer el error source completo al usuario final.

## 5. Brechas detectadas
1. **Error taxonomy:** `adapter_not_configured` hoy agrupa demasiados escenarios (keys inútiles, problemas de red, rate limit).
2. **SDK failure classification:** Falta distinguir `invalid_api_key`, `permission_denied`, `quota_exceeded`, `model_not_found`, `safety_block`, y `network_error` observando la metadata del SDK.
3. **Model registry alignment:** `google_gemini.balanced_text` aparece como modelKey, pero modelos reales pueden estar disabled (aunque bypass para test manual, no es idóneo semánticamente).
4. **Alias readiness:** `balanced_text_current` resuelve, pero debe documentarse si es apto para real retry a largo plazo.
5. **Transport observability:** Hace falta evidencia segura de si el transport fue invocado (un error detallado seguro).
6. **Secret safety:** Mantener API key fuera de logs, docs y errores; seguir filtrando "sk-" y "AIza".
7. **Runtime guard:** Mantener el triple candado intacto.
8. **Product integration gate:** `allowedForProductIntegration` debe seguir `false`.
9. **Test coverage:** Agregar tests de clasificación de errores sin llamar al proveedor real (mockeando el transport).
10. **Manual smoke report:** Registrar `errorCategory` seguro sin el output stringificado completo que podría filtrar secrets.

## 6. Matriz de errores seguros propuesta

| Error futuro | Cuándo usarlo | Puede contener secretos | Readiness resultante | Acción segura |
|---|---|---|---|---|
| `runtime_guard_blocked` | Falla autorización local antes del adapter | No | hold/blocked | revisar flags |
| `adapter_not_configured` | Adapter real no tiene transport/configuración local | No | hold | patch de configuración |
| `invalid_api_key` | Provider rechaza key inválida (SDK catch Auth) | No | hold | rotar/verificar key |
| `permission_denied` | Key sin permiso/API no habilitada | No | hold | habilitar API o permisos |
| `quota_exceeded` | Cuota/billing/rate limit alcanzado (429/billing) | No | hold | revisar cuota GCP |
| `model_not_available` | Modelo no existe/no disponible | No | hold | cambiar modelKey |
| `sdk_error` | SDK falla de forma no categorizada o de red | No | hold | analizar error code seguro |
| `safety_block` | Provider bloquea contenido por safety settings | No | hold | revisar prompt seguro |
| `empty_response` | Provider responde exitosamente pero sin texto usable | No | hold | ajustar parsing prompt |
| `real_retry_succeeded` | Output seguro recibido | No | ready_for_human_review | revisión humana obligatoria |

## 7. Patch plan por archivo futuro

| Archivo futuro candidato | Tipo de cambio futuro | Riesgo | Debe tocarse en 18.31 |
|---|---|---|---|
| `src/lib/ai-orchestration/types.ts` | agregar tipos `errorCategory` (`invalid_api_key`, `quota_exceeded` etc) | Bajo | NO |
| `src/lib/ai-orchestration/gemini-real-transport.ts` | mapear errores SDK a categorías seguras (parsear `_error.message` u object format de forma segurísima) | Medio | NO |
| `src/lib/ai-orchestration/gemini-provider-adapter.ts` | preservar `errorCategory` seguro emitido del transport hacia la respuesta | Medio | NO |
| `src/lib/ai-orchestration/gemini-real-adapter.test.ts` | agregar fake transport stubs para cubrir cada `errorCategory` simulada | Bajo | NO |
| `scripts/ai/gemini-manual-smoke.ts` | mostrar `errorCategory` seguro devuelto si el script falla | Bajo/Medio | NO |
| `scripts/ai/gemini-manual-smoke.test.ts` | tests para CLI parsers sin afectar el real provider mock | Bajo | NO |
| `docs/CURRENT_PROJECT_STATUS.md` | documentar el plan presente de actualización del proyecto | Bajo | SÍ |

## 8. Tests futuros requeridos
- `invalid_api_key` se clasifica parseando error SDK simulado sin filtrar key original.
- `permission_denied` se clasifica correctamente (403).
- `quota_exceeded` se clasifica correctamente (429).
- `model_not_available` se clasifica correctamente (404/modelo inválido).
- `sdk_error` genérico atrapa excepciones nativas de Node/Network en el try/catch y sanitiza el stack trace.
- Output vacío (sin texto generado pero código 200) produce `empty_response`.
- Runtime guard bloquea peticiones incorrectas devolviendo su error nativo, no llamando al adapter call.
- Adapter retorna explícitamente y de manera no adulterada el errorCategory.
- Smoke script imprime summary con `errorCode` limpio sin stringificar stacks de Node.js.
- Verificaciones negativas: no process.env, no .env, no fetch directo, no Supabase client interactuando, no `ai_gateway_metrics`.

## 9. Criterio de no integración productiva
Aunque 18.32 y 18.33 preparen el adapter, **ningún hito debe integrar Gemini real a módulos productivos** (front-end o API routes de uso de cliente) hasta que:
- Haya retry real explícitamente exitoso con key válida confirmada.
- No haya leaks bajo ninguna métrica de log/observabilidad.
- El readiness pase de `hold` a `ready_for_human_review`.
- Haya revisión técnica manual sobre costo real, rate limit estricto, política de seguridad, billing y plan de rollback local validado y documentado.
- La variable de decisión `allowedForProductIntegration` pase a `true` explícitamente por aprobación manual de arquitectos mediante código hardcodeado (un hito entero aparte).

En 18.31 `allowedForProductIntegration` permanece `false`.

## 10. Secuencia futura recomendada
1. **18.32** — Gemini real adapter readiness patch sin ejecución real (escribir el transport map).
2. **18.33** — Gemini adapter error taxonomy tests sin ejecución real (tests de cobertura con fake transport).
3. **18.34** — Controlled real Gemini retry with verified valid key (solo si pasan 18.32 y 18.33, sin `process.env`, lint exit 0, tsc build limpio, clave probada de forma validada, 1 sola petición real).
4. **18.35** — Human review checklist for Gemini provider activation (cierre de gate para setear el boolean integration).

## 11. Seguridad
- API key usada en 18.31: NO
- API key en docs/git grep/logs: OK ✅ (0 leaks encontrados)
- .env.local leído: NO
- .env leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Migraciones ejecutadas: NO
- MercadoPago tocado: NO
- Production tocada: NO
- Push realizado: NO

## 12. Qué NO se ejecutó
- No se corrió Gemini real, ni `npx tsx scripts/ai/gemini-manual-smoke.ts --mode real`.
- Ningún test fue contra servidores externos.

## 13. Qué NO se modificó
- `src/*`, `scripts/*`, `package.json`, Lockfiles, ni base de datos Supabase. Sólo se alteró documentación.

## 14. Validaciones
| Comando | Resultado |
|---|---|
| gemini-manual-smoke.test.ts | OK ✅ |
| gemini-real-adapter.test.ts | OK ✅ |
| provider-readiness-checklist.test.ts | OK ✅ |
| provider-execution-log.test.ts | OK ✅ |
| npx tsc --noEmit | OK ✅ |
| npm run lint | OK ✅ |
| npm run build | OK ✅ |

## 15. Estado final
- Gemini real ejecutado en 18.31: NO
- API key usada en 18.31: NO
- Código modificado en 18.31: NO
- Readiness: hold
- Reason: real_retry_failed_safe
- allowedForProductIntegration: false

## 16. Próximo paso recomendado
18.32 — Gemini real adapter readiness patch sin ejecución real
