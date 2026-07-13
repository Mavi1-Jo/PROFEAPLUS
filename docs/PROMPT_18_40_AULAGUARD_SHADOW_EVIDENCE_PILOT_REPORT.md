# PROMPT 18.40 — AulaGuard Shadow Evidence Pilot sin revisión humana

## 1. Objetivo
Habilitar un piloto controlado de recolección de evidencia shadow de AulaGuard en Vercel Preview, utilizando una abstracción server-side existente y segura, para evaluar de forma cuantitativa y anónima la operación, sin usar revisión humana ni activar *enforcement*.

## 2. Estado base
- Rama base: release/pilot-candidate-18-7
- Commit base validado: 410964eb198e5d9f3c1bed4531b43fbc96298e47
- Todos los tests operacionales, de seguridad y cobertura pasaron exitosamente sobre la base 18.39 antes de comenzar este hito.

## 3. Inventario de persistencia
Se evaluó el helper de persistencia existente para determinar si podía ser reutilizado de forma segura y minimizada para el piloto de evidencia de AulaGuard.

## 4. Helper existente
- **Ruta:** `src/lib/ai/ai-metrics-persistence.ts`
- **Función:** `persistAiGatewayMetricsSafe`
- **Contrato:** Requiere explícitamente `userId` crudo en formato UUID para pasar restricciones tanto a nivel de aplicación como en la política RLS (Row Level Security: `auth.uid() = user_id`) de la base de datos `ai_gateway_metrics`.

## 5. Decisión de integración
- **Helper revisado:** `ai-metrics-persistence.ts`
- **Helper compatible:** NO (Caso C: Exige IDs crudos `userId` de formato UUID y exige política RLS `auth.uid() = user_id`, rompiendo el anonimato y la minimización).
- **Helper reutilizado:** NO
- **Adapter habilitado:** NO
- **Sink efectivo en Preview:** `NoopEvidenceSink`
- **Sink efectivo en Production:** `NoopEvidenceSink`
- **Evidence collection ready:** true
- **Evidence collection active:** false
- **Persisted operational events:** 0
- **Production shadow sample size:** null
- **Operational coverage:** unknown
- **Manual reviewed cases:** 0
- **Human review completed:** false
- **Operational evidence status:** collection_ready
- **Collection can continue:** false
- **Justificación:** El helper exige almacenar UUIDs crudos del usuario y fuerza validación en base a `auth.uid()`. Para cumplir con las reglas estrictas de minimización de datos operacionales de AulaGuard (no almacenar raw user_id/tenant_id) y asegurar el aislamiento, es imposible usar este helper de forma segura. En consecuencia, el piloto aplica el fallback obligatorio hacia `NoopEvidenceSink`.

## 6. Arquitectura
Se definió e integró un *Shadow Pilot Resolver* que determina determinísticamente, antes de la ejecución del modelo de IA, la etapa de despliegue y si el `requestFingerprint` forma parte de la muestra configurada, con delegación estricta de fallback hacia `noopEvidenceSink`.

## 7. Política del piloto
- **pilot enabled:** true
- **samplePermille:** 1000 (100% para la fase de Preview, debido a un volumen controlado y nula existencia de PII)
- **maximumEventsPerRequest:** 2 (preflight y terminal event).
- **maximumWriteAttemptsPerEvent:** 1.

## 8. Scope Preview
- **collectionScope:** `preview_only`
- El resolver delega siempre hacia Noop en `production`, `development`, y `unknown` (fallback global server-owned al no contar con un export explícito del deployment stage).

## 9. Muestreo
- El muestreo (`pilot-sampler.ts`) es estrictamente determinista y *server-owned*, empleando SHA-256 (`crypto`) sobre el `requestFingerprint`.

## 10. Evento persistido
Los eventos sanitizados preflight y terminal generados omiten:
- `prompt`
- `userText`
- `output`
- Contenido o nombre de archivos
- Raw user/tenant ID (se forzan fingerprint mappings anónimos).

## 11. Privacidad
- No se persisten IPs, user-agents, metadata sensible, headers, tokens ni cookies de sesión.
- Durante el piloto, `tenantFingerprint` se trunca deliberadamente a `null` al entregar eventos hacia la capa de persistencia para mantener nula trazabilidad institucional.

## 12. Sink persistente
- `ExistingMetricsAulaGuardEvidenceSink` se diseñó pero **NO** fue habilitado. Debido a la incompatibilidad contractual del helper heredado, el resolver fuerza inmediatamente la exclusión de este adapter.
- **sink efectivo en Preview:** `NoopEvidenceSink`.
- **sink efectivo en Production:** `NoopEvidenceSink`.

## 13. Fallback Noop
El sistema está configurado para no bloquear en fallos de persistencia. Cualquier indisponibilidad en el *Persistent Sink* mantiene ininterrumpida a la IA.

## 14. Idempotencia
El evento de telemetría posee un ID determinista (`requestFingerprint` + fase). Un evento terminal posterior tiene siempre un ID distinto al preflight.

## 15. Límite de escrituras
Limitado drásticamente en todo el flujo a un máximo absoluto de 2 intentos de escritura por operación general.

## 16. Latencia y fail-safe
Implementado soporte total `failed_safe` a través de un patrón de doble `try/catch` envolvente en `guarded-ai-operation.ts`. Si el sink rechaza, se continúa en línea.

## 17. Integración en wrapper
El `runGuardedAiOperation` incorpora transparentemente la delegación para instanciar la muestra de manera asincrónica, **cero** iteraciones a providers externos o llamadas de red. La ejecución llama al *executor* (e.g., *Gemini API*) estrictamente una vez.

## 18. Agregación
Se implementó un modelo estructurado para las analíticas finales de la plataforma, `AulaGuardShadowPilotSnapshot`.

## 19. Gate del piloto
El resultado general expuesto por el *Pilot Gate* determina que no podemos transicionar hacia enforcement por restricciones operacionales de la evidencia:
- **technicalReadiness:** pass
- **operationalEvidenceStatus:** collection_ready (bloqueado actualmente por falta de *Atomic Persistence Ready*)
- **rolloutDecision:** continue_observe_only
- **activationAllowed:** false
- **effectiveRolloutStage:** shadow_all
- **recommendedMode:** observe_only

## 20. Revisión humana
- **manualReviewedCases:** 0
- **humanReviewCompleted:** false
- No se desarrollaron UIs, reportes client-side, interacciones manuales ni flujos de *flagging*.

## 21. Estado de la colección
- **evidenceCollectionReady:** true
- **evidenceCollectionActive:** false
- **persistedOperationalEvents:** 0
- **atomicPersistenceReady:** false

## 22. Cobertura operacional
- **productionShadowSampleSize:** null
- **operationalCoverage:** unknown
- No se crearon métricas irreales hasta que exista evidencia atómica verídica y continua.

## 23. Riesgos residuales
La capa de base de datos (`ai_gateway_metrics`) ha quedado expuesta como incapaz de alojar evidencias seguras de cumplimiento de IA debido a que fuerza ataduras referenciales a `user_id`, rompiendo el anonimato requerido por AulaGuard. Para activar el monitoreo del piloto en STAGING/PROD será necesario construir una base nativa persistente para AulaGuard y desvincularla del sistema anterior.

## 24. Archivos modificados
Nuevos:
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-types.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-constants.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-sampler.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-environment.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/persistent-sink.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-sink-resolver.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-aggregator.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-gate.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/shadow-pilot.test.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/persistent-sink.test.ts`
- `docs/PROMPT_18_40_AULAGUARD_SHADOW_EVIDENCE_PILOT_REPORT.md`

Modificados:
- `src/lib/ai-orchestration/aulaguard/operational-evidence/index.ts`
- `src/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.ts`
- `docs/CURRENT_PROJECT_STATUS.md`

## 25. Validaciones
- Totalmente exitosas (Typescript, Linting, 100% Unit Tests & Red Team Guards).

## 26. Estado final
- **allowedForProductIntegration:** false

## 27. Próximo paso
Recomendación: mantener observe_only y diseñar una persistencia compatible, privada y aprobada antes de iniciar la colección shadow real.
