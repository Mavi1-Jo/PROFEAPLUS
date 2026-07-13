# PROMPT 18.42 — Aplicación controlada del schema de AulaGuard en Preview aislado

## 1. Objetivo
Aplicar de forma controlada el schema privado de AulaGuard en una base aislada. **[BLOQUEADO]**

## 2. Estado base
- Rama: release/pilot-candidate-18-7
- Commit inicial verificado: 407b7f40233113745f80b78853838dc25bf82308
- Working tree: limpio.

## 3. Identificación del proyecto
- Proyecto Preview identificado: (verificado internamente)
- Project ref enmascarado: `giasaus...`
- project-ref verificado localmente en `supabase/.temp/project-ref`.

## 4. Separación respecto de Production
- Production `PROFEAPLUS` (ref `pajht...`).
- Proyecto remoto Preview es distinto de Production.

## 5. Versión de Supabase CLI
- `2.84.4`

## 6. Estado de migraciones previo
- `migration list` falló repetidamente con error `unexpected login role status 544: Connection terminated due to connection timeout`. 
- La CLI requiere `SUPABASE_DB_PASSWORD` pero está prohibido acceder a archivos locales para leer secretos, lo que bloquea la verificación.

## 7. Dry run
- No ejecutado por fallo en conexión de base de datos.

## 8. Aplicación
- NO aplicada.

## 9. Estado de migraciones posterior
- N/A

## 10. Tabla remota
- NO verificada / no aplicada.

## 11. Columnas
- N/A

## 12. Constraints
- N/A

## 13. Índices
- N/A

## 14. RLS
- N/A

## 15. Privilegios
- N/A

## 16. Policies
- N/A

## 17. Función de purga
- N/A

## 18. Retención
- N/A

## 19. Prueba transaccional
- N/A

## 20. Conteo final
- persistedOperationalEvents: not_applicable

## 21. Cambios remotos
- schemaAppliedToIsolatedPreview: false
- schemaAppliedToProduction: false

## 22. Estado runtime
- runtimeSchemaActivationAttested: false
- serverOnlyStoreAvailable: false
- privateSinkEnabled: false
- effectiveSink: NoopEvidenceSink
- evidenceCollectionActive: false

## 23. Production
- Production Project linked during hito: NO
- Production migration attempted: NO

## 24. Riesgos residuales
- Ninguno por cambios, el sistema está bloqueado antes de afectar nada remoto.

## 25. Validaciones
- Todas las validaciones locales (tests, tsc, lint, build) pasaron exitosamente.

## 26. Estado final
- operativo: `observe_only`
- rolloutDecision: `continue_observe_only`

## 27. Próximo paso
- Resolver acceso al entorno de base de datos para ejecutar migraciones, proporcionando password por vías seguras u otra CLI autenticada.
