# PROMPT 18.41 — AulaGuard persistencia privada compatible para evidencia shadow

## 1. Objetivo
Diseñar e implementar una capa de persistencia privada, minimizada, idempotente y server-only para AulaGuard, resolviendo la incompatibilidad estructural del sistema heredado de métricas sin utilizar datos crudos de identidad ni exponer información de estudiantes o prompts.

## 2. Estado base
- Rama base: release/pilot-candidate-18-7
- Commit base validado: e921411c97a9b29ccde5c23dc890950114b9b9ef
- La recolección de evidencia shadow en Preview usaba estrictamente `NoopEvidenceSink`.

## 3. Incompatibilidad del helper anterior
El helper heredado (`ai-metrics-persistence.ts`) exige almacenar UUIDs crudos (`userId`) e impone verificación de `auth.uid() = user_id` en RLS. Esto contradice directamente el principio de AulaGuard de minimizar datos al no almacenar ni trazar `userId` o `tenantId`.

## 4. Inventario de acceso server-only
No se identificó ningún cliente server-only (sin sesión) previamente habilitado o aprobado en `src/lib/` para escritura de bases de datos operacionales de este tipo (solo existe un `createServiceClient` legacy en `supabase/service.ts`). Por este motivo, el adapter productivo permanece deshabilitado hasta contar con aprobación e inyección segura.

## 5. Decisión arquitectónica
Se diseñó un schema dedicado (`aulaguard_shadow_evidence`) junto con un store (`AulaGuardShadowEvidenceStore`) que opera de manera asíncrona, y un sink privado (`PrivateAulaGuardShadowEvidenceSink`) que envuelve la escritura con un timeout `Promise.race()`. Durante 18.41, el sink efectivo sigue siendo `NoopEvidenceSink`.

## 6. Esquema privado
Migración única: `20260713000000_create_aulaguard_shadow_evidence.sql`.

## 7. Columnas
La tabla almacena:
- `event_id` y `request_fingerprint`
- Categorías: `phase`, `operation_key`, `module_key`, `plan_tier`, `source`, `result_class`.
- Evaluaciones: `scope_proposed_decision`, `scope_effective_decision`, `hard_cost_decision`, `reason_groups`, `integration_warnings`.
- Tiempos: `occurred_at_minute_bucket`, `expires_at`, `created_at`.
- Uso acotado (sizes): `input_size_bucket`, `output_size_bucket`, `latency_bucket`, `file_count_bucket`, `executor_calls_observed`.
- Flags: `duplicate_execution_suspected`, `contains_raw_input`, `contains_raw_output`, `contains_student_data`.

## 8. Campos prohibidos
La tabla **NO** contiene:
- `user_id` ni `tenant_id`.
- Prompts ni outputs de IA.
- Contenido o nombres de archivos.
- `payload jsonb` genérico.

## 9. Constraints
- Longitud estricta para keys (50) y arrays (10).
- Valores restringidos mediante `check (contains_raw_input = false)`, asegurando por base de datos la no persistencia accidental de contenido.
- `expires_at > created_at`.

## 10. RLS y privilegios
- `enable row level security` y `force row level security`.
- Revoke total sobre la tabla y la función de purga para `anon`, `authenticated` y `public`.
- No existen policies públicas. La escritura debe ser 100% server-only mediante un token o rol elevado.

## 11. Append-only e idempotencia
- `event_id` es clave primaria.
- La duplicación de eventos está gestionada en la capa de negocio mediante `insertIfAbsent`. El sistema previene el registro múltiple o mutación del mismo evento para `requestFingerprint + phase`.

## 12. Retención
Se establece una retención base obligatoria (`AULAGUARD_SHADOW_EVIDENCE_RETENTION_DAYS = 30`). La migración provee una función programable (`purge_expired_aulaguard_shadow_evidence()`), aunque su ejecución programada (`pg_cron`) no está activa en 18.41.

## 13. Store server-only
Se definió la interfaz `AulaGuardShadowEvidenceStore` con métodos aislados de escritura `insertIfAbsent` y lectura consolidada `readAggregate` que no devuelve arrays de filas crudas, ocultando detalles de base de datos a nivel consumidor.

## 14. Sink privado
El `PrivateAulaGuardShadowEvidenceSink` se encarga de:
- Recibir el evento.
- Sanitizar, limitar la longitud y mapear datos hacia `AulaGuardShadowEvidenceRecord`.
- Aplicar `failed_safe` en fallos (no se exponen stack traces subyacentes).

## 15. Timeout y fail-safe
Implementado con `Promise.race` con un timeout agresivo por defecto de 250ms sin reintentos. La demora o error subyacente (Caso C y Timeout) forzarán un retorno determinista de `failed_safe`, evitando bloquear la operación del gateway o de AulaGuard.

## 16. Agregación privada
`AulaGuardPrivateAggregateSnapshot` precalcula la analítica sobre los buckets. Devuelve cero rastros identificables:
- `containsRawRows: false`
- `containsFingerprints: false`

## 17. Resolver
El `resolvePrivatePersistenceDeploymentStatus` dicta que el entorno no está desplegado ni configurado todavía (`sinkEnabled: false`, `schemaDeployed: false`, `status: persistence_ready_not_deployed`).

## 18. Estado de despliegue
- Migración: Creada pero no aplicada a ningún entorno.
- Store: Modelado e interfaces construidas (y probado por proxy).
- Sink Privado: Implementado pero no habilitado para el gateway.

## 19. Privacidad
Se garantiza por schema de DB, y validación lógica del mapper en tests unitarios, la total ausencia de PII y trazabilidad inversa.

## 20. Riesgos residuales
La retención de la tabla queda como inefectiva (y acumulará datos) hasta que se declare y active el worker de purga.

## 21. Archivos modificados
Nuevos:
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-types.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-constants.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/shadow-evidence-store.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistent-sink.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-resolver.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence.test.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistent-sink.test.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistence-contract.test.ts`
- `supabase/migrations/20260713000000_create_aulaguard_shadow_evidence.sql`
- `docs/PROMPT_18_41_AULAGUARD_PRIVATE_SHADOW_PERSISTENCE_REPORT.md`

Modificados:
- `src/lib/ai-orchestration/aulaguard/operational-evidence/index.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/pilot-sink-resolver.ts`
- `src/lib/ai-orchestration/aulaguard/operational-evidence/shadow-pilot.test.ts`
- `docs/CURRENT_PROJECT_STATUS.md`

## 22. Validaciones
- Totalmente exitosas (Typescript, Linting, 100% Unit Tests & Red Team Guards, Contract Tests).

## 23. Estado final
- **oldHelperCompatible:** false
- **dedicatedSchemaPrepared:** true
- **schemaAppliedRemotely:** false
- **serverOnlyStoreAvailable:** false, salvo evidencia real
- **privatePersistentSinkEnabled:** false
- **effectiveSink:** NoopEvidenceSink
- **evidenceCollectionReady:** true
- **evidenceCollectionActive:** false
- **persistedEvents:** 0
- **operationalEvidenceStatus:** persistence_ready_not_deployed
- **manualReviewedCases:** 0
- **activationAllowed:** false
- **allowedForProductIntegration:** false

La migración fue creada localmente pero no aplicada a ningún proyecto remoto.

## 24. Próximo paso
18.42 — Aplicación controlada del schema en entorno Preview aislado
