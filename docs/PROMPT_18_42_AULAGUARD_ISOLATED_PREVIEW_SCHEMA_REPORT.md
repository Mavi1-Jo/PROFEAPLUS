# PROMPT 18.42 — Aplicación controlada del schema de AulaGuard en Preview aislado

## 1. Objetivo
Aplicar de forma controlada el schema privado de AulaGuard en una base aislada. **[COMPLETADO]**

## 2. Estado base
- Rama: release/pilot-candidate-18-7
- Commit inicial verificado: cd8630f6cc3bc201576f722f3fec36b3cec5faf3
- Working tree: limpio.

## 3. Identificación del proyecto
- Proyecto Preview antiguo conservado e intacto (ref `giasau...`).
- Proyecto nuevo staging limpio creado y enlazado: `profeaplus-staging-clean-20260714` (ref `jbwbmd...`).

## 4. Separación respecto de Production
- Production `PROFEAPLUS` (ref `pajht...`).
- Proyecto remoto Preview es distinto de Production.
- Production intacta.

## 5. Versión de Supabase CLI
- `2.84.4`

## 6. Estado de migraciones
- 35 migraciones Git-tracked aplicadas (34 históricas + 1 AulaGuard).
- Sin migration repair.
- Historial alineado correctamente entre Git y la base de datos remota.

## 7. Schema remoto y datos
- Sin copia de datos (Auth users=0, students=0, courses=0).
- Sin Storage copiado salvo buckets técnicos.
- Sin LangGraph tables.
- Tabla AulaGuard verificada (event_id primary key, constraints de privacidad, RLS y Force RLS habilitados).
- Privilegios: anon, authenticated y PUBLIC sin privilegios. Sin policies públicas.

## 8. Estado runtime
- AULAGUARD_PRIVATE_PERSISTENCE_ENABLED: false
- AULAGUARD_FORCE_OBSERVE_ONLY: true
- privateSinkEnabled: false
- effectiveSink: NoopEvidenceSink
- evidenceCollectionActive: false
- activationAllowed: false
- allowedForProductIntegration: false
- FREE_TRIAL_CREDITS: 100
- persistedOperationalEvents: 0
- runtimeSchemaActivationAttested: false
- serverOnlyStoreAvailable: false

## 9. Validaciones y Protección
- Data Safety Check, AI Orchestrator, AulaGuard y Provider Gateway se mantuvieron intactos sin modificaciones.
- Todas las validaciones locales (tests, tsc, lint, build) pasaron exitosamente.

## 10. Riesgos residuales
- Ninguno. Production sigue intacta, el entorno Preview está completamente operativo en observe_only, y el schema se aplicó a una instancia aislada.

## 11. Estado final
- operativo: `observe_only`
- rolloutDecision: `continue_observe_only`
- schema reproducible desplegado en staging limpio

## 12. Próximo paso
- PROMPT 18.43 — Store server-only y activación de colección shadow exclusivamente en Preview
