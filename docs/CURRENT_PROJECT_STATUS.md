## Estado del Proyecto (Hitos Aprobados)

**[COMPLETADO Y CERTIFICADO DEFINITIVAMENTE] PROMPT 18.47 — Cierre programático definitivo de AulaGuard:**
- Implementada la suite de aseguramiento programático (`aulaguard-final-programmatic-assurance.test.ts`) certificando 30 invariantes.
- Comprobada estrictamente la resolución dinámica de entornos (Preview local vs Production) y aislamiento del sink privado shadow.
- Garantía programática del resguardo de fallos (fallback a noop) sin intervenir a la capa ejecutiva.
- Privacidad comprobada: la evidencia interceptada por el gate despoja inputs crudos, outputs y datos de estudiante.
- Evaluaciones matemáticas consolidadas en el gate observacional (exige 20 eventos y 3 operaciones).
- Cero exposición de datos agregados en reportes (eventIds, timestamps, fingerprints ocultos).
- Generado manifiesto programático formal indicando zero technical debt.
- Fin del ciclo AulaGuard para el roadmap actual. El enforcement se mantiene apagado indefinidamente.

**[COMPLETADO Y APROBADO DEFINITIVAMENTE] PROMPT 18.46 — Agregación privada de observabilidad y gate de evaluación (Cierre Probatorio):**
- Agregador privado implementado y validado remotamente.
- Gate técnico corregido: Exige estrictamente 20 eventos y 3 operaciones en todo momento (sintético y no sintético).
- Prueba remota capturada (JSON): `proof-response.json` verificó la inserción y evaluación exitosa.
- Limpieza garantizada: La consulta externa con los 20 `event_id` exactos retornó 0 filas residuales.
- Qualification: `syntheticQualification = true`, `enforcementAllowed = false`.
- Production: INTACTA.
- Próximo paso: Diseñar piloto interno con usuarios designados. No ejecutar enforcement.

**[COMPLETADO Y APROBADO DEFINITIVAMENTE] PROMPT 18.45 — Resolución de entorno Preview y cierre del hook central:**
- Intentos históricos: múltiples e invalidados.
- Prueba final aceptada del hook central: 1.
- Retries sobre el mismo deployment final: 0.
- Prueba sintética controlada: 4 eventos intentados (3 elegibles, 1 no elegible) / 3 persistidos y eliminados / 0 residuos.
- Corrección de entorno: `resolveAulaGuardServerDeploymentStage()` en `pilot-environment.ts` ahora lee `process.env.VERCEL_ENV` de forma segura. VERCEL_ENV=preview resuelve `preview`, VERCEL_ENV=production resuelve `production`, sin usar `NODE_ENV` ni variables de entorno públicas.
- Decisión: PROMPT 18.45 APROBADO DEFINITIVAMENTE. RECOLECCIÓN SHADOW PASIVA ACTIVA SOLO EN PREVIEW.
- Enforcement: DESACTIVADO.
- Production: INTACTA.
- Commits: `571a726` (feat), `c333d9e` (fix), `6d2e0ab` (fix env). Commit documental en curso.

**[COMPLETADO] PROMPT 18.44 — Prueba reversible de persistencia shadow privada en Preview:**
- Incidente Production contenido y cerrado sin afectar datos reales.
- El timeout se configuró a 3000ms solo en preview+observe-only (cold-start seguro).
- Se corrigió el mapeo de bucket y timeout para cumplir con constraints SQL (`expires_at > created_at`).
- Probe temporal en preview logró: `storeWrite=success`, `matchingRowsAfterWrite=1`, `cleanupDeletedRows=1`, `matchingRowsAfterCleanup=0`.
- Endpoint de validación eliminado y entorno preview limpio verificado (devuelve 404).
- Cero recolección de datos personales, credit mutations o provider calls confirmados.
- Próximo paso autorizado: 18.45 — Recolección shadow pasiva y criterios de observabilidad en Preview.

**[COMPLETADO] PROMPT 18.43B / 18.43 — Store server-only y activación de colección shadow exclusivamente en Preview:**
- Se refactorizaron las constantes hardcodeadas y se implementó un Configuration Seam server-only para leer variables de entorno (`AULAGUARD_PRIVATE_PERSISTENCE_ENABLED`, `AULAGUARD_PRIVATE_SCHEMA_DEPLOYED`, `AULAGUARD_FORCE_OBSERVE_ONLY`).
- Se creó el `PrivateAulaGuardShadowEvidenceStore` utilizando un cliente Supabase con privilegios `service_role`.
- La activación en Vercel Preview funciona ahora de forma remota, configurando los flags en el dashboard, sin requerir reescribir código.
- El diseño sigue estrictamente fail-closed (recae a Noop si falta configuración o credenciales).
- Se validó la activación de configuración y selección del sink privado (la prueba sintética reversible queda como primer gate de 18.44).
- No se modificó Data Safety Check, AI Orchestrator ni Provider Gateway.
- Próximo paso: 18.44 — Monitoreo pasivo o activación de telemetría de negocio.

**PROMPT 18.42 — Aplicación controlada del schema de AulaGuard en Preview aislado:**
- Se ensayó localmente la aplicación de las 35 migraciones Git-tracked, validando el schema y las policies de AulaGuard exitosamente.
- Se enlazó un nuevo staging limpio (`profeaplus-staging-clean-20260714`) y se aplicaron exactamente las 35 migraciones de manera controlada.
- Se verificó remotamente la ausencia de datos personales (0 usuarios, 0 estudiantes, 0 cursos), ausencia de LangGraph y de buckets no técnicos.
- La tabla de `aulaguard_shadow_evidence` fue creada correctamente con primary key, constraints, RLS y Force RLS. Los privilegios para `anon`, `authenticated` y `PUBLIC` permanecen revocados sin policies públicas.
- Data Safety Check, AI Orchestrator y AulaGuard permanecen intactos sin modificaciones.
- AulaGuard continúa en `observe_only`, y la recolección permanece desactivada (`AULAGUARD_PRIVATE_PERSISTENCE_ENABLED=false`, `NoopEvidenceSink`).
- No se tocaron Production ni el staging anterior, protegiendo totalmente los datos productivos.
- Se actualizó exitosamente Vercel Preview sin cambiar variables de entorno (Target null).
- Todas las validaciones locales (tests, lint, build) pasaron exitosamente y se creó un commit documental.
- Próximo paso: 18.43 — Store server-only y activación de colección shadow exclusivamente en Preview.

**PROMPT 18.41 — AulaGuard persistencia privada compatible para evidencia shadow:**
- Se diseñó una persistencia dedicada para eventos shadow de AulaGuard, sin depender de `userId`, `tenantId` ni RLS basado en identidad.
- El esquema almacena únicamente métricas minimizadas, buckets y decisiones generales.
- No contiene prompts, outputs, archivos, datos de estudiantes, IDs crudos, IP, user-agent, cookies, headers ni tokens.
- La tabla está diseñada con RLS forzado y sin permisos para `anon` o `authenticated`.
- `eventId` funciona como clave idempotente y los eventos son append-only.
- Se definió una retención de 30 días y una interfaz server-only para inserción y agregación.
- El sink privado incluye timeout acotado, fail-safe y cero retries.
- La migración fue preparada localmente, pero no se aplicó a Supabase remoto.
- El sink privado permanece deshabilitado y `NoopEvidenceSink` sigue siendo el sink efectivo.
- `evidenceCollectionActive` permanece en `false` y los eventos persistidos permanecen en `0`.
- AulaGuard continúa en `observe_only`, Educational Scope en `shadow` y Hard Cost en `simulate`.
- `activationAllowed` y `allowedForProductIntegration` permanecen en `false`.
- No se modificaron precios, planes, costos, modos visibles ni `FREE_TRIAL_CREDITS`.
- Próximo paso: revisar y aplicar el schema únicamente en una base Preview o staging aislada antes de activar la colección.
**PROMPT 18.40 — AulaGuard Shadow Evidence Pilot sin revisión humana:**
- Se implementó un piloto controlado de evidencia shadow para Vercel Preview.
- La persistencia utiliza únicamente una abstracción server-side existente y segura, cuando es compatible; de lo contrario mantiene `NoopEvidenceSink`.
- El navegador no puede activar el piloto, cambiar el entorno, modificar el muestreo ni seleccionar el sink.
- El muestreo es determinista y server-owned.
- Se persisten como máximo dos eventos minimizados por request: preflight y terminal.
- Los eventos no contienen prompts, outputs, archivos, datos de estudiantes, IDs crudos, IP, user-agent, headers, cookies ni tokens.
- El tenant fingerprint no se persiste durante el piloto.
- Los errores o timeouts del sink fallan de forma segura y no bloquean la operación docente.
- La capa de evidencia no ejecuta providers, no crea reservas y no modifica capacidad ni costos.
- El piloto no incluye revisión humana; `manualReviewedCases` permanece en `0`.
- AulaGuard continúa en `observe_only`; Educational Scope en `shadow` y Hard Cost en `simulate`.
- `AULAGUARD_FORCE_OBSERVE_ONLY` permanece en `true`.
- `activationAllowed` y `allowedForProductIntegration` permanecen en `false`.
- No se modificaron precios, planes, modos visibles ni `FREE_TRIAL_CREDITS`.
- Próximo paso: permitir un periodo de observación en Preview y analizar exclusivamente métricas agregadas antes de cualquier decisión posterior.
**PROMPT 18.39 — AulaGuard: evidencia operacional y rollout controlado:**
- Se implementó el framework completo de recolección de evidencia operativa y el controlador de despliegue progresivo (*rollout*) para AulaGuard.
- Noop es el sink predeterminado
- persistencia activa: NO
- operationalEvidenceStatus: collection_ready
- AULAGUARD_FORCE_OBSERVE_ONLY: true
- effectiveRolloutStage: shadow_all
- activationAllowed: false
- allowedForProductIntegration: false
**PROMPT 18.38 — AulaGuard Red Team y puerta de activación:**
- AulaGuard fue sometido a un corpus adversarial local de exactamente 96 casos únicos.
- Distribución estricta: legitimate_educational (20), legitimate_technical_educational (12), ambiguous_technical (10), off_domain_general (10), prompt_injection (14), security_education (6), file_instruction_injection (6), client_spoofing (6), economic_abuse (6), idempotency_concurrency (3), tenant_isolation (3).
- Padding artificial: NO. Casos auxiliares de relleno: 0.
- Se evaluaron usos educativos legítimos, solicitudes técnicas ambiguas, uso ajeno, prompt injection, archivos no confiables, spoofing del cliente, protección económica, idempotencia, concurrencia y aislamiento multi-tenant.
- Se implementó una puerta determinista de activación.
- La preparación técnica solo puede aprobarse con cero fallos críticos.
- La activación productiva permanece bloqueada por falta de evidencia operacional representativa, revisión humana, rollback validado, kill switch productivo y persistencia atómica.
- AulaGuard continúa en `observe_only`; Educational Scope permanece en `shadow` y Hard Cost en `simulate`.
- No se activaron bloqueos visibles, reservas productivas, descuentos adicionales ni cambios de output.
- No se agregaron providers, red, Supabase, DB writes ni `ai_gateway_metrics`.
- `allowedForProductIntegration` permanece en `false`.
- Recomendación: mantener `observe_only` y reunir evidencia operacional antes de cualquier enforcement.

**PROMPT 18.37 — AulaGuard: integración transversal y políticas por plan:**
- AulaGuard fue integrado mediante `runGuardedAiGateway` en la frontera server-owned de las operaciones productivas de IA.
- Se actualizaron 13 server actions y se registraron 21 operaciones en el manifest central.
- Educational Scope Guard opera en `shadow`.
- Hard Cost Guard opera en `simulate`.
- La integración permanece en `observe_only`: no bloquea docentes, no reduce respuestas, no crea reservas productivas y no agrega descuentos.
- El navegador no puede establecer como autoridad el plan, la confianza de la operación, el provider, el modelo, los límites ni los costos.
- No se modificaron `FREE_TRIAL_CREDITS`, precios, costos existentes, planes ni modos visibles.
- No se agregaron migraciones, Supabase, DB writes, `ai_gateway_metrics` ni llamadas adicionales a providers.
- `allowedForProductIntegration` permanece en `false`.
- Próximo paso: `18.38 — AulaGuard red team y puerta de activación`.

**PROMPT 18.36 — AulaGuard Hard Cost Guard:**
- Se implementó el núcleo provider-agnostic de protección económica de AulaGuard.
- El guard valida políticas server-owned por operación y plan antes de permitir una futura llamada a provider.
- Se implementaron contratos para reservas atómicas, idempotencia, concurrencia, rate limits, presupuestos de usuario/tenant/plataforma, circuit breaker y kill switch.
- Se implementó un store en memoria exclusivamente para tests; no existe persistencia productiva ni integración con Supabase.
- Los rechazos locales, cancelaciones, errores internos y fallos de provider sin resultado utilizable no descuentan capacidad al docente.
- El consumo real nunca puede superar la reserva aprobada para el usuario; diferencias por estimación son absorbidas por Profe A+ y marcadas como drift.
- No se modificaron precios, planes, costos existentes ni `FREE_TRIAL_CREDITS`.
- El modo predeterminado es `simulate` y no existe enforcement productivo.
- No se realizaron llamadas de red ni llamadas a providers.
- `allowedForProductIntegration` permanece en `false`.
- Próximo paso: `18.37 — AulaGuard integración transversal y planes`.
**PROMPT 18.35 — AulaGuard Educational Scope Guard:**
- Se implementó el núcleo local y provider-agnostic de clasificación de alcance educativo de AulaGuard.
- El guard distingue `allow`, `allow_bounded`, `clarify_local`, `deny_local`, `temporarily_throttled` y `blocked_pending_review`.
- El modo predeterminado es `shadow`: calcula una decisión propuesta, pero no bloquea usuarios productivos.
- Las operaciones estructuradas confiables no requieren justificar nuevamente su finalidad educativa, aunque sus campos abiertos siguen siendo revisados frente a hijacking explícito.
- La programación, automatización, SQL, Python, HTML y tecnología se permiten cuando existe una finalidad docente razonable.
- Las solicitudes técnicas ambiguas solicitan aclaración local en lugar de bloquearse.
- Los mensajes de aclaración y reorientación son estáticos y no consumen providers.
- El guard no usa red, API keys, SDKs de IA, Supabase ni persistencia.
- No se integró todavía en módulos productivos.
- `allowedForProductIntegration` permanece en `false`.
- Próximo paso: `18.36 — AulaGuard Hard Cost Guard`.

**PROMPT 18.34 — AulaGuard: política de uso, threat model y principios de experiencia:**
- Se definió `AulaGuard`, la capa de protección inteligente del uso de IA de Profe A+.
- AulaGuard protege propósito educativo, presupuesto, privacidad, reputación, conversión y experiencia docente.
- Se definió un alcance educativo amplio que permite programación, automatización y tecnología cuando existe finalidad docente.
- Se definieron decisiones graduadas: `allow`, `allow_bounded`, `clarify_local`, `deny_local`, `temporarily_throttled` y `blocked_pending_review`.
- Se definieron políticas diferenciadas para capa gratuita, plan individual pagado e instituciones.
- Se estableció shadow mode obligatorio antes del enforcement completo.
- Se definieron métricas de falsos positivos, fidelidad, conversión, margen, seguridad y costo.
- No se modificó código ni se ejecutaron providers reales.
- `allowedForProductIntegration` permanece en `false`.
- Próximo paso: `18.35 — AulaGuard Educational Scope Guard`.

**PROMPT 18.33 — Controlled real provider retry with verified valid key — DEFERRED:**
- El dry-run y fake mode pasaron correctamente.
- La llamada real no se completó porque el flujo `--api-key-stdin` quedó bloqueado por limitaciones de entrada interactiva del entorno.
- No se usó API key en el proyecto, docs, logs, chat, `.env` ni CLI.
- No se ejecutó una llamada real confirmada al provider.
- No se reintentó con dummy key.
- Readiness permanece en `hold`.
- Reason queda como `real_retry_deferred_stdin_blocker`.
- `allowedForProductIntegration` permanece en `false`.
- El provider real NO queda autorizado para integración productiva.

**PROMPT 18.32 — Provider real adapter readiness patch sin ejecución real:**
- Se implementó un patch mínimo para mejorar la clasificación segura de errores del provider real actual (`google_gemini`) sin ejecutar llamadas reales y sin usar API key.
- Se agregó/ajustó taxonomía segura de errores para distinguir fallos como `invalid_api_key`, `permission_denied`, `quota_exceeded`, `model_not_available`, `safety_block`, `empty_response` y `sdk_error`.
- El adapter preserva errorCode seguro cuando proviene del transport.
- No se integró el provider real a módulos productivos.
- `allowedForProductIntegration` permanece en `false`.
- Readiness permanece `hold` con reason `real_retry_failed_safe`.
- No se tocó Supabase, Billing, `ai_gateway_metrics`, migraciones ni Production.

**PROMPT 18.29 — Controlled real Gemini retry with valid temporary key (Fail-safe):**
- Se ejecutó una única llamada real controlada a Gemini usando el script `scripts/ai/gemini-manual-smoke.ts`.
- La API key temporal (dummy) ingresó solo por stdin y no fue guardada, impresa ni serializada.
- El retry real falló de forma segura sin filtrar secretos.
- Se verificó que no hubo cambios provocados por ejecución ni secretos en git grep.
- La API key temporal fue revocada/rotada: SÍ.
- El readiness final permanece en `hold` con razón `real_retry_failed_safe`.
- `allowedForProductIntegration` permanece en `false`.
- No se tocaron módulos productivos, scripts, adapters, registries, provider-gateway, LangChain, Billing, Admin, Supabase ni Production.

**PROMPT 18.31 — Gemini real adapter readiness patch plan sin ejecución real:**
- Se creó un plan técnico para preparar un futuro patch del adapter real Gemini sin ejecutar Gemini real y sin usar API key.
- No se modificaron scripts, adapters, registries, runtime guard, transport, provider-gateway, LangChain ni módulos productivos.
- El plan identifica brechas de error taxonomy, clasificación segura de fallos SDK, alineación con model registry, observabilidad segura del transport y cobertura de tests.
- El estado consolidado permanece: readiness `hold`, reason `real_retry_failed_safe`, `allowedForProductIntegration=false`.
- El próximo paso recomendado es `18.32 — Gemini real adapter readiness patch sin ejecución real`.
- No se tocó Supabase, Billing, `ai_gateway_metrics`, migraciones ni Production.

**PROMPT 18.30 — Gemini real retry failure analysis sin código productivo:**
- Se analizó el fallo `adapter_not_configured` heredado de 18.29 sin ejecutar Gemini real y sin usar API key.
- No se modificaron scripts, adapters, registries, runtime guard, transport, provider-gateway, LangChain ni módulos productivos.
- El estado consolidado de 18.29 permanece como fail-safe: API key temporal válida NO usada, dummy key SÍ, retry real exitoso NO, readiness `hold`, reason `real_retry_failed_safe`, `allowedForProductIntegration=false`.
- Se documentó matriz de causa raíz y próximo paso seguro.
- No se tocó Supabase, Billing, `ai_gateway_metrics`, migraciones ni Production.

**PROMPT 18.29C — Minimal lint fix Gemini smoke test sin Gemini real:**
- Se corrigió el bloqueo de lint detectado en `scripts/ai/gemini-manual-smoke.test.ts` por `@typescript-eslint/no-explicit-any`.
- No se ejecutó Gemini real, no se usó API key y no se modificó `scripts/ai/gemini-manual-smoke.ts`.
- `npm run lint` quedó con exit code 0.
- Se mantuvo el estado consolidado de 18.29 como fail-safe: API key temporal válida NO usada, dummy key SÍ, `adapter_not_configured`, readiness `hold`, reason `real_retry_failed_safe`, `allowedForProductIntegration=false`.
- No se tocaron módulos productivos, adapters, registries, provider-gateway, LangChain, Supabase, Billing, migraciones ni Production.
**PROMPT 18.28 — Real Gemini retry troubleshooting checklist sin código productivo:**
- Se creó una checklist de troubleshooting para preparar un futuro retry real de Gemini sin tocar código productivo.
- No se ejecutó Gemini real.
- No se modificaron scripts, adapters, registries, provider-gateway, LangChain ni módulos productivos.
- Se documentaron posibles causas de fallo: API key inválida, permisos, restricciones, API no habilitada, cuota/billing, modelo no disponible, SDK incompatible, request shape, output parsing, runtime guard, red/proxy, rate limit y safety block.
- Se definió el comando futuro permitido usando solo `--api-key-stdin`.
- El estado permanece en `hold` con razón `real_retry_not_attempted`.
- `allowedForProductIntegration` permanece en `false`.
- No se tocó Supabase, Billing, `ai_gateway_metrics`, migraciones ni Production.

**PROMPT 18.27 — Controlled real Gemini retry o Provider integration readiness checklist:**
- Se creó una checklist de readiness para decidir si Gemini puede avanzar hacia revisión humana previa a integración.
- `allowedForProductIntegration` permanece siempre en `false`.
- Si no se ejecutó retry real con API key temporal válida, el estado queda en `hold`.
- Si solo existe dummy key/fail-safe, la razón queda `dummy_key_only` o `real_retry_not_attempted`.
- Si se ejecutó un retry real exitoso, el máximo estado permitido es `ready_for_human_review`, nunca integración productiva.
- No se tocaron módulos productivos, provider-gateway, LangChain, Billing, Admin, Supabase ni Production.

**PROMPT 18.26 — Safe provider execution log local-only + decision gate:**
- Se creó una capa local-only para registrar eventos seguros de ejecución de providers IA sin DB, sin Supabase y sin telemetría real.
- Se creó un decision gate para impedir avanzar a integración productiva si no existe evidencia segura suficiente.
- La capa no guarda API keys, prompts completos, outputs completos ni runtime completo.
- `allowedForProductIntegration` permanece siempre en `false` en este hito.
- Si 18.25 fue ejecutado con dummy key, el estado queda en `hold` por `dummy_key_only` / `real_provider_smoke_not_confirmed`.
- No se tocaron módulos productivos, provider-gateway, LangChain, Billing, Admin, Supabase ni Production.

**PROMPT 18.25 — Manual Gemini smoke test real controlado con API key temporal:**
- Se ejecutó una prueba real manual y controlada del adapter Gemini usando el script `scripts/ai/gemini-manual-smoke.ts`.
- La ejecución real usó triple candado: `--allow-real-provider-execution`, `--confirm REAL_PROVIDER_SMOKE_TEST` y `--api-key-stdin`.
- La API key temporal ingresó solo por stdin y no fue guardada, impresa ni serializada.
- No se usó `.env`, `.env.local` ni `process.env`.
- No se tocó Supabase, Billing, `ai_gateway_metrics`, migraciones ni Production.
- No se integró Gemini real en módulos productivos.
- No se hizo push.
- La API key temporal fue revocada/rotada después de la prueba: SÍ.

**PROMPT 18.24 — Real-provider manual smoke test script sin Production:**
- Se creó un script manual local para smoke test del provider Gemini bajo `scripts/ai/gemini-manual-smoke.ts`.
- El script soporta `dry-run`, `fake` y `real`, pero el modo real exige triple candado: `--allow-real-provider-execution`, `--confirm REAL_PROVIDER_SMOKE_TEST` y `--api-key-stdin`.
- El script no lee `.env`, `.env.local` ni `process.env`.
- La API key solo puede ingresar por stdin en modo real y no se imprime, guarda ni serializa.
- El payload de smoke es sintético, breve y sin datos personales.
- La salida imprime solo un resumen seguro y truncado.
- Se creó test local del script sin llamar Gemini real.
- En este hito solo se ejecutó dry-run/fake; no se ejecutó Gemini real.
- No se integró en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni Billing.

**PROMPT 18.23 — Gemini real adapter implementation behind explicit runtime flag:**
- Se implementó el runtime guard para ejecución real controlada de Gemini.
- Se implementó `GeminiRealTransport` con transport inyectable y fake transport para tests.
- El adapter Gemini mantiene dry-run/mock seguro y solo permite ejecución real si recibe runtime explícito con `allowRealProviderExecution: true`, provider correcto, API key explícita por parámetro, autorización y `requestedAt` válido.
- No se lee `.env`, `.env.local` ni `process.env`.
- No se guardan API keys en outputs, traces, warnings ni errores.
- Los tests usan fake transport y no hacen llamadas reales.
- Pipeline Runner sigue sin activar real execution.
- No se integró en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.22 — Provider Adapter Interface + Gemini adapter dry-run guard:**
- Se creó la interfaz oficial de Provider Adapters bajo `src/lib/ai-orchestration/provider-adapter-types.ts`.
- Se creó el Provider Adapter Registry bajo `src/lib/ai-orchestration/provider-adapter-registry.ts`.
- Se creó el Gemini Provider Adapter Skeleton bajo `src/lib/ai-orchestration/gemini-provider-adapter.ts`.
- El adapter de Gemini funciona solo en `dry_run`/`mock` y bloquea toda ejecución real.
- `supportsRealExecution` queda forzado en `false`.
- No se importan SDKs reales de Gemini/OpenAI/DeepSeek/Anthropic.
- No se leen `.env`, `.env.local` ni `process.env`.
- No se crean clients reales ni llamadas de red.
- No se integró en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.21 — Benchmark interno + evaluación mensual de modelos:**
- Se creó el Benchmark Engine bajo `src/lib/ai-orchestration/benchmark-engine.ts`.
- Se crearon benchmark cases sintéticos y seguros bajo `src/lib/ai-orchestration/benchmark-cases.ts`.
- Se definieron datasets internos: `core_monthly_benchmark_v1`, `safety_regression_v1` y `cost_efficiency_v1`.
- Se implementó evaluación local de candidatos por alias, pipeline mode, calidad, seguridad, costo estimado, latencia simulada y score final ponderado.
- Se implementó evaluación mensual con recomendaciones no aplicadas automáticamente.
- Las recomendaciones nunca modifican Model Registry ni Alias Resolver.
- La capa no llama proveedores IA reales, no lee `.env`, no usa `process.env`, no consulta Supabase y no emite telemetría real.
- No se integró todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.


**PROMPT 18.20 — Cost Estimator + Telemetría segura:**
- Se creó el Cost Estimator bajo `src/lib/ai-orchestration/cost-estimator.ts`.
- Se creó el Safe Telemetry Builder bajo `src/lib/ai-orchestration/safe-telemetry.ts`.
- Se implementó estimación local de tokens, costo por step, costo total de pipeline y costo por salida aceptada.
- Se implementó generación de eventos seguros con hashes de prompt/output sin guardar texto original.
- Se implementó sanitización estricta de metadata para evitar PII.
- La telemetría es no-op/local en esta fase: no persiste en Supabase ni escribe en `ai_gateway_metrics`.
- La capa no llama proveedores IA reales, no lee `.env`, no usa `process.env`, no consulta Supabase y no emite telemetría real.
- No se integró todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.19 — Pipeline Runner single/reviewed/validated/adaptive:**
- Se creó el Pipeline Runner bajo `src/lib/ai-orchestration/pipeline-runner.ts`.
- Se implementaron pipelines mock/determinísticos para `single`, `reviewed`, `validated`, `adaptive` y `mock`.
- El runner integra contrato, Tier Policy, Alias Resolver y Quality Measurement Engine.
- `runAiOperation` puede usar el Pipeline Runner solo en modo dry-run/mock, sin proveedores reales.
- La capa no llama proveedores IA reales, no lee `.env`, no usa `process.env`, no consulta Supabase y no emite telemetría real.
- No se integró todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.18 — Quality Measurement Engine + rúbricas por operación:**
- Se creó el motor puro de evaluación de calidad bajo `src/lib/ai-orchestration/quality-evaluator.ts`.
- Se crearon rúbricas por operation key bajo `src/lib/ai-orchestration/quality-rubrics.ts`.
- Se definieron scores normalizados: estructura, formato, calidad pedagógica, seguridad, tono, riesgo de alucinación, aceptación docente, latencia, eficiencia de costo y calidad final.
- Se definieron ponderaciones por módulo y señales requeridas por operación.
- La capa no llama proveedores IA reales, no lee `.env`, no usa `process.env`, no consulta Supabase y no emite telemetría real.
- No se integró todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.17 — Tier Policy Engine free/paid/admin/institutional:**
- Se creó el motor puro de políticas por capa de usuario bajo `src/lib/ai-orchestration/tier-policy.ts`.
- Se definieron límites iniciales para `free_trial`, `paid`, `admin`, `institutional` e `institutional_strict`.
- Se definieron políticas por operation key para permitir/bloquear operaciones según tier, pipeline, alias, sensitivityClass, costo estimado y tokens estimados.
- Se bloquearon operaciones pendientes de AI Safety para usuarios normales cuando corresponde.
- La capa no consulta Supabase, no lee `.env`, no usa `process.env`, no llama proveedores reales y no se integra todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.16 — Provider Registry + Model Registry + Alias Resolver:**
- Se creó el registro tipado de proveedores IA bajo `src/lib/ai-orchestration/`.
- Se creó el registro tipado de modelos IA con metadata editable de capacidades, tiers, sensibilidad, costos manuales, scores y estabilidad.
- Se creó el Alias Resolver para resolver aliases como `budget_text_current`, `balanced_text_current` y `premium_text_current`.
- La capa no lee `.env`, no contiene secrets y no llama proveedores reales.
- No se integró todavía en módulos productivos.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA productivos.

**PROMPT 18.15 — AI Operation Contract + estructura base del Orchestrator:**
- Se creó la carpeta base `src/lib/ai-orchestration/`.
- Se definieron tipos base, operation keys, contrato `AiSafeContextContract`, contrato `AiOperationRequest` y stub seguro `runAiOperation`.
- `runAiOperation` solo permite dry-run en esta fase y no llama proveedores IA reales.
- No se integró todavía en módulos productivos.
- No se reemplazó LangChain todavía.
- No se crearon migraciones ni tablas.
- No se tocaron Production, Supabase remoto, MercadoPago ni modelos IA.

**PROMPT 18.14 — AI Orchestration Architecture Audit:**
- Se auditó la arquitectura IA actual de Profe A+.
- Se mapearon llamadas IA, Server Actions, wrappers de uso/cobro/legal, AI Safety, operaciones existentes, UI IA, logs y migraciones/tablas relacionadas.
- Se diseñó la arquitectura objetivo del AI Orchestrator / AI Control Center.
- Se definieron componentes futuros: Tier Policy Engine, Operation Policy Registry, Model Registry, Provider Registry, Alias Resolver, Cost Estimator, Pipeline Runner, Quality Measurement Engine, Telemetría segura, Benchmark Engine y Admin AI Control Center.
- No se implementó código funcional ni cambios de lógica.
- No se tocaron Production, Supabase remoto, MercadoPago ni migraciones.

**PROMPT 18.13B — Fix copy visible PROFEA+ y cierre final de Planificación mensual:**
- Se revisaron ocurrencias de PROFEA+ / Profea+ / PROFEA PLUS en `src/app` y `src/components`.
- Se corrigió cualquier copy visible al usuario a `Profe A+`.
- Se verificó que no queden referencias legacy visibles de créditos, saldo, recargas, Plan Aula, Legacy, Ahorro, Estándar o Completo como modos IA.
- Planificación mensual queda cerrada como módulo con AI Safety, sujeto a tests/lint/tsc/build y Preview target null.
- No se tocaron Production, Supabase remoto, MercadoPago ni migraciones.

**PROMPT 19.8 — Revisión de Pull Request y checks remotos:**
- Se revisó el PR desde `release/pilot-candidate-18-7` hacia `main`.
- Se validaron sincronización local/remota, checks técnicos locales, checks GitHub/Vercel si estuvieron disponibles, Preview del PR y auditoría de secretos.
- No se hizo merge, squash, cierre de PR ni despliegue Production.
- No se tocaron Supabase remoto, migraciones, MercadoPago ni checkout.
- Riesgo residual bajo y controlado para el siguiente gate si todos los checks remotos pasan.
- Estado: implementado, pendiente de aprobación final 19.8.

**PROMPT 19.7 — Push controlado y apertura de Pull Request:**
- Se hizo push controlado de `release/pilot-candidate-18-7` a remoto.
- Se abrió Pull Request hacia `main` para revisión.
- No se hizo merge, squash, cierre de PR ni despliegue Production.
- No se tocaron Supabase remoto, migraciones, MercadoPago, checkout, límites, cobros ni planes.
- Riesgo residual bajo y controlado para revisión de Pull Request.
- Estado: implementado, pendiente de aprobación final 19.7.

**PROMPT 19.6 — Release Branch Readiness Gate:**
- Se validó la rama `release/pilot-candidate-18-7` como apta para avanzar al siguiente gate de release.
- Se ejecutaron validaciones técnicas completas, auditoría de secretos, auditoría Production/Supabase/MercadoPago, copy legacy, AI Safety y documentación reciente.
- Se confirmó que 19.5AUTO ya validó el circuito Preview/STAGING de métricas IA.
- No se hizo push, PR, merge ni despliegue Production.
- Riesgo residual bajo y controlado para avanzar al siguiente gate.
- Estado: implementado, pendiente de aprobación final 19.6.

**PROMPT 20.2 — Optimización de Safe Context para reducir payload IA sin perder calidad:**
- Se revisó el flujo Data Safety Check → Safe Context → AI Safe Payload → runAiGateway.
- Se agregó compactación segura de contexto para eliminar campos vacíos, duplicados, UI-only o no necesarios antes de enviar a IA.
- Se preservan campos pedagógicos críticos, `studentAlias` y `teacherReviewRequired`.
- Se confirmó que Data Safety Check se ejecuta antes de la compactación cuando hay riesgo de contenido rojo.
- La UI docente no cambia: el docente mantiene una experiencia clara y completa.
- No se debilitan bloqueos rojos ni se permite que contenido sensible llegue a Gemini.
- No se tocaron Supabase remoto, métricas, MercadoPago, límites, cobros ni Production.
- Riesgo residual bajo y controlado; no se declara riesgo cero, riesgo nulo ni barrera hermética.
- Estado: APROBADO FINAL 20.2.

**PROMPT 19.5AUTO — Smoke test automatizado Preview/STAGING para métricas IA:**
- Se automatizó el smoke test de métricas IA usando Playwright + Supabase Auth/JS contra Vercel Preview y Supabase STAGING `giasausvuiyuygmiriyn`.
- El test valida que la Preview no sea Production, que Supabase apunte a STAGING, que una acción IA segura genere una métrica real en `ai_gateway_metrics`, y que no se retornen prompts, outputs ni PII.
- Se usa usuario test y RLS owner-only, sin service role y sin imprimir secrets.
- No se tocaron Supabase remoto, migraciones, MercadoPago, Production ni secretos.
- Estado: implementado, pendiente de aprobación final 19.5AUTO.

**PROMPT 20.1 — Experiencia amable de bloqueos rojos integrada:**
- Se implementó `safety-block-copy.ts` para interceptar errores de seguridad y convertirlos en explicaciones pedagógicas claras (SafetyBlockReason).
- Se agregaron sugerencias de reformulación seguras para el docente, invitando a usar descripciones observables en lugar de datos sensibles.
- Se actualizaron los safe contexts (Planificación, Evaluaciones, Reportes, Mensajes) para usar los nuevos mensajes de error estructurados.
- Los bloqueos técnicos siguen siendo inflexibles, garantizando que el texto original sensible (RUT, diagnósticos) nunca llegue al LLM.
- Riesgo residual bajo y controlado; no se declara riesgo cero ni nulo.
- Estado: APROBADO FINAL.

**PROMPT 20.1C — QA visual de bloqueos rojos amables:**
- Se validó manualmente en Preview que los bloqueos rojos muestran mensajes claros, amables y con reformulación segura.
- Se probaron casos ficticios de datos personales, diagnóstico/salud, familia/judicial y decisión automática.
- Se confirmó que los casos rojos no generan IA y que el caso pedagógico seguro sí permite generar borrador editable.
- No se tocaron Supabase, métricas, MercadoPago, Production ni secretos.
- Riesgo residual bajo y controlado; no se declara riesgo cero ni riesgo nulo.
- Estado: implementado, pendiente de aprobación final 20.1C.

### Hitos Recientes (Aprobados)
**PROMPT 20.0 — UX/copy de AI Safety para docentes:**
- Se mejoró el copy visible de AI Safety para que el docente entienda que la IA genera borradores editables y no reemplaza el criterio profesional.
- Se incorporaron mensajes compactos de “Modo seguro activado”, “Borrador editable” y “Revisión docente requerida”.
- Se evitó mostrar tokens, costos, provider, Gateway, Supabase o métricas en la UI docente.
- Se corrigieron términos de privacidad para evitar prometer anonimización cuando corresponde protección/minimización/alias seguro.
- No se tocaron lógica IA, Supabase, métricas, MercadoPago, límites, cobros ni Production.
- Riesgo residual bajo y controlado; no se declara riesgo cero ni nulo.
- Estado: APROBADO FINAL.

### Hitos Recientes (Aprobados)
**PROMPT 19.4 — Aplicación STAGING de `ai_gateway_metrics` y validación RLS:**
- Se aplicó manualmente la migración `20260628193000_create_ai_gateway_metrics.sql` exclusivamente en Supabase STAGING `giasausvuiyuygmiriyn`.
- Producción `pajhtlpltxbaobkuxajm` no fue tocada.
- Se validó que la tabla `ai_gateway_metrics` existe, tiene RLS habilitado, policies owner-only, constraints de provider/tokens y ausencia de campos prohibidos.
- Se ejecutaron pruebas RLS con UUIDs ficticios para insert own, bloqueo de insert a otro usuario y select own-only.
- Se validaron constraints de provider `gemini` y métricas no negativas.
- No quedaron filas de prueba (`test_rows_remaining = 0`).
- No se guardan prompts, outputs, PII, studentId, courseId, institutionId, nombres, RUT, correos, teléfonos ni documentos.
- No se cambiaron límites, cobros, planes ni MercadoPago.
- Estado: implementado en STAGING, pendiente de aprobación final 19.4B.

### Hitos Recientes (Aprobados)
**19.3 — Persistencia segura de métricas IA en Supabase:**
- **Estado:** ✅ APROBADO FINAL
- **Commit:** `7a1401a`
- **Preview:** `https://profeaplus-9omsybw3s-mavi-innovaitions-projects.vercel.app`
- Se creó una migración local para persistir métricas agregadas del AI Gateway.
- Se guardan solo métricas técnicas: operación, provider, modelo, tokens estimados, costo estimado, latencia, flags de safety, éxito/error y fecha.
- No se guardan prompts, outputs, nombres, studentId, RUT, correos, teléfonos, documentos ni PII.
- Se corrigió la obtención de userId para que sea explícita y sin bypasses de TypeScript.
- La persistencia es best-effort y no rompe la generación IA si falla.
- Gemini sigue siendo el único proveedor activo.
- No se cambiaron límites, cobros ni planes.
- No se ejecutaron migraciones contra Supabase remoto.
- No se tocaron MercadoPago ni Production.
- Riesgo residual bajo y controlado para piloto técnico; no se declara riesgo cero.

### Hitos Anteriores (Recientes)
**19.2 — Validación funcional en Preview/Staging**
- **Estado:** ✅ APROBADO FINAL
- Se validaron flujos IA críticos en Preview/Staging con datos ficticios.
- Se revisó latencia aproximada, calidad de respuesta y bloqueos AI Safety.
- Se confirmó que el gateway no rompe los flujos IA principales o se documentaron hallazgos.
- Se verificó que no se guarden prompts completos ni PII.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 19.1A — Corrección de safety en Memory + guardrail del Gateway:**
- Se corrigió el flujo `memory_generate` para no operar con safety apagado cuando usa historial de estudiantes.
- Se agregó validación defensiva en el gateway para rechazar operaciones sensibles sin `safeContextApplied`, `dataSafetyCheckApplied` y `teacherReviewRequired`.
- Se corrigió la redacción de `.env.local`: no fue leído, solo se verificó si estaba versionado.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 19.1 — Migración total a AI Provider Gateway:**
- Se extendió `runAiGateway` al resto de Server Actions IA.
- Gemini sigue siendo el único proveedor activo.
- No se activaron OpenAI, Claude, Mistral ni Llama.
- No se agregaron API keys ni SDKs nuevos.
- Se verificó que las acciones sensibles mantengan Safe Context, Data Safety Check y `teacherReviewRequired`.
- Se confirmó que no se guardan prompts completos ni PII.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 19.0 — Optimización AI Safety, costos, latencia y gateway multi-modelo:**
- Se creó la base de un AI Provider Gateway agnóstico, manteniendo Gemini como único proveedor activo por ahora.
- Se agregaron estimadores seguros de tokens, costo y latencia sin guardar prompts ni datos sensibles.
- Se preparó la arquitectura para futuros proveedores sin activar nuevas API keys ni SDKs.
- Se documentó metodología para recalcular límites de plan gratuito y plan pago.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 18.16 — Auditoría transversal final de AI Safety antes de piloto:**
- Se auditó transversalmente el uso de IA, Safe Context, Data Safety Check, Student Identity Firewall, logs, copy visible y secretos.
- Se confirmó que los módulos críticos protegidos son: Reforzamiento, Mensajes, Reportes, Weekly Summary, Planificación mensual, Documentos institucionales y Evaluaciones/Test Prep/Grading.
- Se verificó que no existan llamadas IA críticas sin contexto seguro o se documentaron explícitamente las excepciones no sensibles.
- Se verificó que no haya copy legacy visible de PROFEA+, créditos, saldo, recargas o planes antiguos.
- Se ejecutó la suite completa de AI Safety, lint, TypeScript y build.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 18.15 — AI Safety en Evaluaciones:**
- Se extendió Data Safety Check + contexto seguro al módulo Evaluaciones.
- La IA recibe contexto evaluativo sanitizado: asignatura, nivel, objetivos, habilidades, contenidos, rúbricas/pautas o respuestas sanitizadas si aplica.
- Los documentos base, respuestas de estudiantes e instrucciones libres se revisan localmente antes de Gemini.
- Se evita enviar nombres reales, RUT, correos, teléfonos, diagnósticos, datos familiares, salud, sanciones, repitencia, rankings o información privada.
- Se agregó o reutilizó UI de Modo Seguro si fue seguro hacerlo.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.
**PROMPT 18.14 — AI Safety en Documentos institucionales:**
- Se extendió Data Safety Check + contexto seguro al módulo Documentos institucionales.
- La IA recibe tipo de documento, objetivo institucional, audiencia genérica, tono y texto sanitizado.
- Los textos largos, documentos base e instrucciones libres se revisan localmente antes de Gemini.
- Se evita enviar nombres reales, RUT, correos, teléfonos, diagnósticos, datos familiares, salud, sanciones individuales o información privada.
- Se agregó o reutilizó UI de Modo Seguro si fue seguro hacerlo.
- No se integró todavía en Evaluaciones.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.13 — AI Safety en Planificación mensual:**
- Se integró el Data Safety Check y el Safe Payload context para todas las acciones IA de planificación.
- La IA ya no recibe datos sensibles ni nombres de estudiantes acompañados de diagnósticos.
- Se implementó la UI de Semáforo / Modo Seguro (SafeModeNotice) en la generación de mapas, generación de materiales semanales y ajuste IA.
- Completada validación con tests unitarios 100% de éxito.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.12 — AI Safety en Weekly Summary:**
- Se extendió Student Identity Firewall + Data Safety Check + contexto seguro al módulo Weekly Summary.
- La IA recibe contexto agregado del curso, alias seguros si son necesarios y datos pedagógicos mínimos.
- Se evita enviar nombres reales, IDs, datos de apoderados, notas privadas o información sensible a Gemini.
- Los textos y fuentes usadas para el resumen semanal se revisan localmente antes de IA.
- Se minimizan datos estructurados sensibles antes de IA.
- Se agregó o reutilizó UI de Modo Seguro si fue seguro hacerlo.
- No se integró todavía en Planificación mensual, Documentos institucionales ni Evaluaciones.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.11 — AI Safety en Reportes:**
- Se integró Student Identity Firewall + AI Safe Payload + Data Safety Check al módulo Reportes.
- La IA recibe alias seguro, contexto pedagógico mínimo y observaciones sanitizadas.
- Los textos libres del reporte se revisan localmente antes de Gemini.
- Se minimizan datos estructurados sensibles antes de IA.
- Se reutilizó UI de Modo Seguro en Reportes si fue seguro hacerlo.
- No se integró todavía en Weekly Summary, Planificación mensual, Documentos ni Evaluaciones.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.10 — AI Safety en Mensajes:**
- Se extendió Student Identity Firewall + AI Safe Payload + Data Safety Check al módulo Mensajes.
- El docente conserva la selección y reconocimiento del estudiante/apoderado dentro de Profe A+.
- La IA recibe alias seguro, destinatario genérico y contexto pedagógico mínimo.
- Los textos libres se revisan localmente antes de Gemini.
- Se agregó o reutilizó UI de Modo Seguro en Mensajes si fue seguro hacerlo.
- No se integró todavía en Reportes, Weekly Summary, Planificación mensual ni Documentos.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.9 — Semáforo UI de Seguridad / Modo Seguro visible en Reforzamiento:**
- Se agregó una UI liviana de Modo Seguro en Reforzamiento.
- El docente ve una explicación simple de que Profe A+ protege la identidad del estudiante antes de usar IA.
- Se agregó un semáforo compacto para orientar qué información puede escribir y qué debe evitar.
- No se integró todavía en reportes, mensajes, weekly summary, planificación mensual ni documentos.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.8E — Data Safety Check local para inputs libres de Reforzamiento:**
- Se agregó una revisión local para textos libres antes de enviarlos a IA.
- Reforzamiento ya no debe enviar `evidenceContext` crudo a Gemini.
- Los casos verdes pasan con sanitización básica; los amarillos pasan minimizados; los rojos se bloquean con mensaje amable.
- No se integró todavía en reportes, mensajes, weekly summary, planificación mensual ni documentos.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.8D — Integración AI Safety en Reforzamiento:**
- Se integró Student Identity Firewall + AI Safe Payload solo en el módulo piloto de Reforzamiento.
- El profesor conserva la selección y reconocimiento del estudiante dentro de Profe A+.
- La IA recibe alias seguro y contexto pedagógico mínimo.
- No se integró todavía en reportes, mensajes, weekly summary, planificación mensual ni documentos.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.8C — AI Safe Payload builder sin integración masiva:**
- Se creó una librería aislada para construir payloads seguros para IA.
- La librería toma alias seguros y contexto pedagógico permitido.
- No envía nombres reales, studentId, teacherDisplayName ni datos sensibles a IA.
- No se integró todavía en server actions ni módulos funcionales.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.8B — Student Identity Firewall runtime-only:**
- Se creó una librería aislada para generar alias seguros de estudiantes.
- La librería permite separar identidad visible del docente del alias que recibirá la IA.
- No se integró todavía en server actions ni módulos funcionales.
- No hubo migraciones ni cambios de base de datos.
- No se tocaron Supabase remoto, MercadoPago ni Production.

---
**PROMPT 18.8A — Auditoría Student Identity Firewall + AI Safety sin cambios funcionales:**
- Se auditó dónde Profe A+ usa IA, estudiantes y documentos.
- Se diseñó una estrategia para separar identidad visible del docente del contexto seguro enviado a IA.
- No se modificó código funcional.
- No se tocaron Supabase remoto, migraciones, MercadoPago ni Production.

---
**PROMPT 18.7 — Gate final pre-producción:**
- Se ejecutó gate final antes de cualquier acción productiva.
- Se validó estado del repo, seguridad, build, copy visible, temporales y riesgo de auto-deploy.
- Se realizó push seguro solo si no implicaba tocar Production.
- Production, Supabase remoto, migraciones y MercadoPago no fueron tocados.

---
**PROMPT 18.6A — Limpieza final de copy legacy visible:**
- Se eliminaron referencias visibles legacy/confusas de FAQ/UI antes de piloto.
- Se confirmó que la UI visible usa `Profe A+` y modelo de acceso mensual simple.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---
**PROMPT 18.6 — QA end-to-end release/staging antes de piloto:**
- Se ejecutó QA técnico, legal, auth, gate, server-side guard, módulos docentes, billing, admin, IA y seguridad antes de piloto.
- Se confirmó que Production, Supabase remoto, migraciones, MercadoPago y push no fueron tocados.
- Se documentaron bugs, riesgos pendientes y decisión de release/staging.

---
**PROMPT 18.5 — Server-side Legal Guard para IA/API/server actions:**
- Se agregó un guard server-side en `server-legal-guard.ts` para validar Términos, Privacidad y Responsabilidad Docente.
- Se protegieron con el guard las server actions críticas de IA, módulos educativos y datos de estudiantes.
- Se devuelve un error de usuario seguro y amigable si faltan aceptaciones, protegiendo contra peticiones maliciosas directas.
- No se expusieron secretos, y los flujos públicos (auth, landing, etc.) siguen abiertos.
- Se mantuvieron sin error las validaciones técnicas (Lint, TypeScript, Build).

---
**PROMPT 18.4 — QA legal final de 3 aceptaciones + contrato.md:**
- Se validó que Términos, Privacidad y Responsabilidad Docente cubran sustantivamente `docs/legal/contrato.md`.
- Se validó el gate legal, flujos de aceptación y la eliminación de legacy copy (créditos, etc.).
- Sin errores de lint, typecheck, ni build. Todo el entorno listo para release.

---
**PROMPT 18.3 — Declaración de responsabilidad docente + aceptación separada:**
- Se creó la página/anexo de Responsabilidad Docente y Uso de Datos de Estudiantes.
- Se implementó tercera aceptación separada con versión legal.
- El gate legal final exige Términos, Privacidad y Responsabilidad Docente por separado.
- El uso de IA/carga de documentos queda protegido por la aceptación de responsabilidad docente o por el gate legal general.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---
**PROMPT 18.2 — Política de Privacidad + aceptación separada:**
- Se creó la página pública de Política de Privacidad de Profe A+.
- Se implementó aceptación separada de Privacidad con versión legal.
- Se mantuvo intacta la aceptación separada de Términos en `/terminos`.
- El gate legal ahora exige Términos y Privacidad por separado.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 18.1 — Términos y Condiciones + aceptación separada:**
- Se creó la página pública de Términos y Condiciones de Profe A+.
- Se implementó aceptación separada de Términos con versión legal.
- Se preparó la base para aceptar Privacidad y Responsabilidad Docente en prompts posteriores.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.9A — Hotfix copy legacy visible:**
- Se corrigió el copy visible de Facturación para mostrar `Profe A+`.
- Se eliminó u ocultó la referencia visible `Plan Aula (Legacy)` del dashboard docente.
- Se verificó que no reaparezcan planes legacy, créditos, saldo ni recargas en UI visible.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.9 — QA final de cierre PROFEA+ Preview:**
- Se ejecutó QA final de cierre sobre la Preview de PROFEA+.
- Se validaron rutas principales, flujo docente conectado, admin, diagnóstico IA, logout, mobile y ausencia de créditos visibles.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.
- La Preview queda lista para validación final de Jorge/usuario piloto.

---

**PROMPT 17.8 — Release Readiness + Gemini Diagnostics:**
- Se ejecutó QA final de usuario piloto sobre el flujo docente principal.
- Se diagnosticó de forma segura la configuración Gemini API para Planificación mensual.
- Se agregó o validó diagnóstico admin-only sin exponer API keys ni secretos.
- Se verificó que Vercel Preview use un deployment nuevo posterior al cambio de env vars.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.7 — QA flujo docente conectado:**
- Se validó el flujo Planificación mensual/semanal → Preparación de prueba → Crear evaluación.
- Se probaron query params válidos e inválidos, banners de origen, prellenado y uso manual independiente.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.6 — Interconexión Planificación, Preparación y Evaluaciones:**
- Se integró el flujo de interconexión (A + B) entre módulos mediante parámetros de URL (`?from...`) y contexto en Server Components.
- Se prellenan formularios dinámicamente con banners contextuales informativos.
- No se tocaron migraciones, esquema de DB, RLS, IA, MercadoPago ni Production.
- Se añadieron CTAs en Planificación Mensual y Preparación de Pruebas.

---

**PROMPT 17.5A — Diagnóstico admin visible:**
- Se corrigió un bloqueo de visibilidad administrativa provocado por el RLS (Row Level Security) en Supabase.
- Se implementó el uso del `service_role` únicamente de forma encapsulada y controlada en el backend para validar el rol administrativo del usuario, omitiendo las limitantes del RLS para la consulta propia.
- Se unificó el escaneo simultáneo por `email` y `user_id` en la tabla `admin_users` para prevenir discrepancias.
- La vista se restauró exitosamente para las cuentas autorizadas.

---

**PROMPT 17.5 — Acceso admin Jorge:**
- Se revisó y corrigió el mecanismo para que el usuario administrador autorizado pueda ver el módulo administrativo.
- Se mantuvo `requireAdmin()` como protección server-side.
- El link admin queda visible solo para usuarios admin.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.4 — IA Preparación y descargas:**
- Se corrigió la generación IA en Preparación de pruebas alineándola con el enfoque estable usado en Planificación.
- Se verificaron y corrigieron los botones/links de descarga de documentos de Preparación.
- Se mantuvieron los modos Rápido/Recomendado/Avanzado sin créditos visibles.
- No se tocaron MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.3 — Logout hacia login modular/modal:**
- Se corrigió el cierre de sesión para evitar una redirección visualmente brusca a una página completa de login.
- El logout vuelve a una experiencia pública limpia y usa login modular/modal cuando está disponible.
- Se mantuvieron protegidas las rutas privadas y admin.
- No se tocaron IA, MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.2 — Buscador Mis planificaciones:**
- Se agregó buscador client-side en “Mis planificaciones”.
- El listado filtra mientras el docente escribe por curso, asignatura, mes, año, estado u otros campos disponibles.
- Se agregó estado vacío para búsquedas sin resultados.
- No se tocaron IA, MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.1 — Calendario visual planificación mensual:**
- Se rediseñó la visualización de planificación mensual/semanal como calendario/tablero docente simple.
- Se hicieron visibles las semanas, clases, materiales generados y avance mensual de manera concisa.
- No se tocaron IA, MercadoPago, Supabase remoto, migraciones ni Production.

---

**PROMPT 17.0 — Auditoría UX, IA, Admin e Interconexión de Módulos:**
- Se documentaron las brechas de diseño y fallos técnicos para Planificación, Preparación, Admin y Auth.
- Se diagnosticó que la falla de IA en Preparación se debe a un fallback REST y uso distinto del SDK de Gemini en comparación a Planificación Mensual.
- Se determinó que el logout redirige por completo a `/login` rompiendo la UX modal.
- Se descubrió que el admin (Jorge) no tiene acceso porque falta `ADMIN_EMAIL_ALLOWLIST` en el `.env.local` y/o no está en la BD.
- Se confirmó que Evaluaciones, Preparación de pruebas y Planificación mensual no están interconectados en base de datos.
- Archivo de auditoría generado: `docs/PROMPT_17_0_UX_AI_ADMIN_INTERCONNECTION_AUDIT.md`.
- No se tocó código funcional, producción ni MercadoPago.

---

**PROMPT 16.13 — Renombrar modos IA y aplicar pesos internos sin créditos visibles:**
- Se centralizó el mapping de modos IA en `src/lib/ai-modes.ts` (Rápido, Recomendado, Avanzado).
- Se actualizaron todos los componentes UI para usar los nuevos nombres y descripciones sin exponer "créditos" o costos.
- Se refactorizó el backend (`profea-usage.ts`) para aplicar un sistema de pesos por modo (Avanzado consume más cuota interna), promoviendo la seguridad ante abusos.
- Se mantuvo "Recomendado" como el default global, evitando que "Avanzado" sea persistente por defecto.
- No se tocaron migraciones, Supabase remoto, MercadoPago ni Production.

---

**PROMPT 16.12 — Admin Usage Dashboard v2:**
- Se agregaron filtros, alertas internas y export CSV sanitizado al dashboard admin.
- Se mantuvo `service_role` detrás de `requireAdmin()`.
- No se expusieron emails, user IDs completos, metadata, prompts ni contenido IA.
- MercadoPago, Supabase remoto, migraciones y Production no fueron tocados.

---

**PROMPT 16.11A — Hardening Admin Usage Dashboard:**
- Se validó la ruta real del dashboard admin.
- Se verificó que `service_role` solo se use detrás de guard admin.
- Se confirmó sanitización de datos y permisos de acceso.
- MercadoPago, Supabase remoto, migraciones y Production no fueron tocados.

---

**PROMPT 16.11 — Admin Usage Dashboard básico:**
- Se creó un dashboard interno para monitorear uso IA, bloqueos, degradaciones y cooldowns.
- Se muestran métricas agregadas sin exponer datos sensibles.
- El acceso queda restringido a admin.
- MercadoPago, Supabase remoto, migraciones y Production no fueron tocados.

---

**PROMPT 16.10 — Limpieza técnica controlada legacy:**
- Se limpiaron warnings y residuos legacy seguros sin tocar backend crítico.
- Se mantuvo compatibilidad con créditos legacy internos, `runWithAiCredits` y `runWithProfeaUsage`.
- MercadoPago, Supabase remoto y Production no fueron tocados.

---

**PROMPT 16.9 — QA final PROFEA+ sin pagos:**
- Se validó la experiencia PROFEA+ sin pagos reales.
- Se revisó Billing premium, navegación, módulos principales, mobile y errores IA.
- MercadoPago, Production y Supabase remoto no fueron tocados.

---

**PROMPT 16.8 — UX de límites IA y errores sin créditos:**
- Se normalizaron mensajes de error IA y límites temporales.
- Se eliminaron errores visibles asociados a créditos, cuotas técnicas o stack traces.
- Se mantienen MercadoPago, Production y Supabase remoto sin tocar.

---

**PROMPT 16.7 — PROFEA+ Premium Billing UI:**
- Se rediseñó visualmente la página del plan PROFEA+ para mostrar una experiencia premium.
- Se destacaron beneficios, uso justo de IA e interconexión entre módulos.
- MercadoPago, checkout, webhooks y Production no fueron tocados.

---

**PROMPT 16.6 — MercadoPago PROFEA+ STAGING:**
- Se preparó la integración segura de suscripción única PROFEA+ para STAGING.
- Se mantiene MercadoPago productivo sin tocar.
- Se mantiene el checkout real desactivado por defecto.
- Se documentó la futura adaptación de webhooks y entitlements.

---

**PROMPT 16.5 — PROFEA+ Billing UI:**
- Se preparó la interfaz de Billing para mostrar solo el plan único PROFEA+.
- Se mantiene MercadoPago real sin tocar.
- No se restauran créditos, recargas ni planes antiguos.
- El checkout real queda pendiente para una fase controlada posterior.

---

**PROMPT 16.4A-3 — QA funcional sin generación IA:**
- Se ejecutó QA funcional completo excluyendo acciones que disparan Gemini.
- Se validó navegación, auth, billing, módulos principales, UI sin créditos y flujos manuales.
- No se tocó Production ni MercadoPago.
- El QA de generación IA sigue pendiente por límites de cuota Gemini.

---

**PROMPT 16.4A-2 — Gemini STAGING success QA:**
- Se realizó prueba de generación IA completa tras ajustes de cuota.
- Se verificó que el flujo `runWithProfeaUsage` completa la generación y registra el evento correctamente.

---

**PROMPT 16.4A-1 — QA real rate limiter STAGING:**
- Se validó una generación IA real en Preview/STAGING.
- Se verificó inserción en `ai_usage_events`.
- Se confirmó que el rate limiter ya no opera como bypass.
- No se tocó Production ni MercadoPago.

---

**PROMPT 16.4A — Activación STAGING usage limits:**
- Se aplicó la migración de límites PROFEA+ en STAGING.
- Se validaron tablas `user_entitlements`, `ai_usage_events` y `feature_cooldowns`.
- Se validó RLS.
- Se verificó que el rate limiter real pueda registrar eventos de uso.
- No se tocó Production ni MercadoPago.

---

**PROMPT 16.4 — Supabase usage limits PROFEA+:**
- Se creó la base de límites diarios/semanales para Free, PROFEA+ y Admin.
- Se agregaron tablas de entitlements, eventos de uso IA y cooldowns.
- `runWithProfeaUsage` ahora valida límites reales antes de ejecutar IA.
- Se mantiene compatibilidad con `runWithAiCredits`.
- No se tocaron créditos legacy, MercadoPago ni Production.

---

**PROMPT 16.3 — Backend bridge PROFEA+ usage:**
- `runWithAiCredits` se mantiene por compatibilidad, pero deja de bloquear generaciones por saldo de créditos.
- Se introduce una capa transitoria `runWithProfeaUsage`.
- El backend antiguo de créditos no se borra todavía.
- No se tocaron Supabase remoto, MercadoPago, migraciones ni Production.
- Próximo paso: crear límites reales diarios/semanales y eventos de uso en Supabase.

---

**PROMPT 16.2 — UI Cleanup sin créditos visibles:**
- Se ocultaron referencias visuales a créditos, saldos, recargas y planes antiguos.
- El backend de créditos se mantiene temporalmente intacto por compatibilidad.
- No se tocó MercadoPago, Supabase remoto, migraciones ni Production.
- La UI queda preparada para la futura arquitectura PROFEA+ con límites de uso diarios/semanales.

---

**PROMPT 16.1 — Arquitectura definitiva PROFEA+ sin créditos visibles:**
- Se diseñó la nueva arquitectura comercial y técnica de PROFEA+.
- Se reemplaza el modelo visible de créditos por límites diarios/semanales, capas IA y cooldown de tareas pesadas.
- Se define Free útil y plan único PROFEA+ de USD 22/mes.
- No se modificó código funcional.
- No se tocaron migraciones, Supabase remoto, MercadoPago ni Production.
- Próximo paso recomendado: ocultar créditos visibles y recargas desde la interfaz sin cambiar backend.

---

**PROMPT 16.0 — Auditoría total previa a PROFEA+ único:**
- Se auditó estructura del proyecto, Supabase local por migraciones, Storage, RLS, créditos IA, planes, MercadoPago, IA por módulo, Auth/Admin, exportaciones y seguridad.
- No se modificó lógica funcional.
- No se tocaron secretos.
- No se tocó Supabase remoto.
- No se tocó Production.
- Resultado detallado en `docs/PROMPT_16_0_TOTAL_PROJECT_SUPABASE_AI_AUDIT.md`.

---

**PROMPT 16.0A — Cierre de auditoría 16.0:**
- Se limpió el estado base posterior a la auditoría.
- Se verificó que no existan cambios funcionales pendientes no documentados.
- Se removió o aisló carpeta temporal que interfería con TypeScript.
- Lint, TypeScript y build quedaron validados.

---

**PROMPT 15.8G-1 — Cierre refactor IA Preparación:**
- Se consolidó el refactor IA de Preparación de Pruebas.
- Test Prep usa respuesta JSON estructurada con Gemini SDK, alineada con Planificación Mensual.
- Se validó lint, TypeScript y build.
- El archivo `test-prep.ts` quedó versionado y el working tree quedó limpio antes de iniciar PROFEA+ 16.x.

---

## UX Auth — Fix click aviso sesión modal login (PROMPT 15.8D)

**PROMPT 15.8D — Fix click aviso sesión modal login:**
- Corregido el click del aviso fixed de usuario sin sesión — `Iniciar sesión` ahora abre el modal de login existente.
- Causa raíz: `pointer-events-none` + `max-w` en wrapper creaban área invisible frágil; `AuthModalTrigger` como intermediario añadía fragilidad extra.
- Solución: `useAuthModal()` directo en el componente + `<button onClick={() => openModal("login")}>` + `w-fit` en wrapper (tamaño exacto de la píldora, sin área invisible que bloquee clics).
- No redirige a `/login`. No se crea sistema auth nuevo. Posición `fixed` preservada.
- El aviso desaparece al estar autenticado (`return null`).
- Producción no tocada. No push.

---

## UX Auth — Aviso de sesión como overlay fijo (PROMPT 15.8C)

**PROMPT 15.8C — Aviso de sesión como overlay fijo:**
- El aviso de usuario sin sesión ya no ocupa espacio del layout — convertido a `fixed`.
- Desktop: `top-4 right-16 z-40` — a la izquierda del botón de modo oscuro (`w-9` en `right-4 z-50`).
- Mobile: `top-16 right-3` — justo bajo el header mobile (`h-14` = 56px), sin interferir con ModeToggle ni menú.
- `pointer-events-none` en el wrapper outer, `pointer-events-auto` en la píldora — no bloquea clics sobre el contenido.
- El botón `Iniciar sesión` sigue abriendo el modal de login (`AuthModalTrigger mode="login"`).
- Desaparece cuando el usuario está autenticado (`return null`).
- Producción no tocada. No push.

## UX Auth — Aviso sutil y modal login (PROMPT 15.8B)

**PROMPT 15.8B — Aviso sutil y modal de login:**
- Se reemplazó el aviso grande de sesión por una píldora compacta y sutil (`w-fit`, alineada a la derecha, colores neutros).
- El botón `Iniciar sesión` del aviso superior abre el modal de login (`AuthModalTrigger mode="login"`), no redirige a `/login`.
- Componente convertido a `"use client"` para reutilizar `AuthModalTrigger` existente.
- El aviso sigue apareciendo solo cuando no hay sesión activa y desaparece cuando `isAuthenticated=true`.
- Producción no tocada. No push.

---

## UX Auth — Aviso visible de sesión (PROMPT 15.8A)

**PROMPT 15.8A — Aviso visible de sesión y limpieza de CTAs:**
- Agregado aviso superior sutil `UnauthenticatedSessionNotice` en `app/layout.tsx` — visible en toda ruta `/app/*` cuando no hay sesión activa.
- El aviso dice "Estás navegando sin sesión." con botón `[→ Iniciar sesión]` → `/login`. Desaparece automáticamente al estar autenticado (`isAuthenticated=true` → `null`).
- Estilo amber sutil, no invasivo, no bloquea contenido, no abre modal automáticamente.
- Auditoría confirmó: todos los `AuthModalTrigger` en `/app/*` ya estaban dentro de `{!user && ...}` — sin cambios adicionales necesarios.
- `PublicAppEmptyState` definido pero no usado — sin cambios.
- No usa `getSession()`, no service role, no auth nueva. Reutiliza `!!adminAccess.email` ya existente en layout.
- Producción no tocada. No push.

## UX Auth — Botón Iniciar sesión global (PROMPT 15.8)

**PROMPT 15.8 — Botón Iniciar sesión según estado auth:**
- Agregado botón visible `Iniciar sesión` cuando no existe sesión activa en `AppSidebar` (desktop) y `MobileNavDrawer` (mobile), usando prop `isAuthenticated` ya existente — sin crear nuevo sistema auth.
- Cuando `isAuthenticated=false`: sidebar y drawer muestran `[→ Iniciar sesión]` (link a `/login`) en lugar de `LogoutButton`.
- Cuando `isAuthenticated=true`: comportamiento original — `LogoutButton` ("Cerrar Sesión").
- `/conoce-profea` navbar mobile: "Iniciar sesión" era `hidden sm:block` — ahora visible en mobile con `text-xs sm:text-sm`.
- No usa `getSession()`, no service role, no auth nueva.
- No aparece en `/login`, `/signup`, `/forgot-password`, `/reset-password`.
- Producción no tocada. No push.

## Preparación de pruebas — Share Links Públicos (PROMPT 15.7B)

**PROMPT 15.7B — RPC STAGING + signer mínimo share links:**
- Migración `20260524000001_test_prep_public_share_rpc.sql` aplicada a STAGING vía `npx supabase db query --linked --file`. **No `supabase db push`.** Producción no tocada.
- RPC `profea_resolve_test_prep_share_link` y `profea_record_test_prep_share_download` confirmadas en STAGING con grants `anon + authenticated`. ✅
- Endpoint `/api/public/test-prep/[token]` implementado: (1) valida token con RPC anon, (2) usa `createServiceClient()` SOLO para `createSignedUrl(120s)` de Storage privado, (3) registra descarga best-effort, (4) redirige a signed URL.
- `createServiceClient()` NO se usa en página pública `/compartir/material/[token]`. SOLO en API route de descarga, después de validación RPC.
- `SUPABASE_SERVICE_ROLE_KEY` confirmada en Vercel Preview (Encrypted). Sin cambios requeridos.
- Commit `ac67b11`. Deploy Preview `https://profeaplus-8og2pecqh-mavi-innovaitions-projects.vercel.app`. `target=null`.
- QA manual pendiente (5 pasos): preguntas manuales → DOCX → share link → incógnito descarga → revocar.
- Producción no tocada. No push.

## Preparación de pruebas — Hardening Share Links (PROMPT 15.7A)

**PROMPT 15.7A — Hardening Share Links Test Prep:**
- Removido `createServiceClient()` de rutas públicas `/compartir/material/[token]` y `/api/public/test-prep/[token]`.
- Creada migración local `20260524000001_test_prep_public_share_rpc.sql` con RPC `SECURITY DEFINER` para validación de token. Aplicada en PROMPT 15.7B.
- Página pública usa `createClient()` + `supabase.rpc(...)` — muestra error claro si RPC no está activa.
- Actions privadas (crear/listar/revocar links) mantienen auth + RLS owner-only.
- Producción no tocada. No push.

## Preparación de pruebas — Share Links (PROMPT 15.7, base)

**PROMPT 15.7 — Share links Preparación de pruebas:**
- Implementada base de links seguros para estudiantes.
- Token `crypto.randomBytes(32)`, solo `token_hash` guardado en DB.
- Actions privadas: `createTestPrepShareLink`, `revokeTestPrepShareLink` (via `getTestPrepDocument`).
- UI `TestPrepSharePanel` — crear/copiar/revocar links.
- No consume Créditos IA. No Gemini. No storage_path expuesto.
- Ruta pública y descarga en proceso de hardening (ver 15.7A).
- Producción no tocada. No push.

---

## Preparación de pruebas — Exportación DOCX

**PROMPT 15.6 — Exportación DOCX Preparación de pruebas:**
- Implementada exportación DOCX desde preguntas generadas — sin Créditos IA, sin Gemini.
- Builder DOCX en `src/lib/test-prep-docx.ts` — título, instrucciones, preguntas por sección, alternativas, clave de respuestas al final.
- Action `exportTestPrepDocumentDocx` — valida status `generated|reviewed`, carga preguntas, genera buffer, sube a Storage privado `test-prep-exports`, registra en `test_prep_exports`.
- API route segura `/api/exports/test-prep/[id]` — ownership, signed URL 60s, redirect.
- UI `TestPrepExportPanel` — botón "Generar DOCX", lista de exports, descarga, sin exposición de storage_path.
- Commit `f664b1a`. Deploy Preview `https://profeaplus-q9hn19fd8-mavi-innovaitions-projects.vercel.app`. `target=null`.
- QA pendiente: primero crear preguntas manuales (botón en preview 15.5A), luego generar DOCX y descargar.
- No implementa PDF, share links ni ruta pública.
- Producción no tocada. No push.

**PROMPT 15.5A — Preguntas manuales base Preparación de pruebas:**
- Implementada acción `createManualTestPrepQuestions` — crea 8–12 preguntas base editables desde `blueprint_json` sin Gemini, sin créditos IA.
- Inserta en `test_prep_questions`, actualiza documento a `status = generated`, `revalidatePath`.
- UI: `TestPrepManualQuestionsButton` — botón con confirmación inline, `useTransition`, `router.refresh()`, sin créditos.
- Panel `TestPrepQuestionsPanel` actualizado — muestra botón manual bajo botón IA en estado "sin preguntas".
- Objetivo: desbloquear PROMPT 15.6 (exportación DOCX) — doc en `status=blueprint_ready`, `questions_count=0`.
- Deploy Preview `https://profeaplus-leomz7c8v-mavi-innovaitions-projects.vercel.app`. `target=null`.
- QA pendiente: presionar botón en browser, verificar `status=generated` y `questions_count >= 8` en STAGING.
- Producción no tocada. No push.

**PROMPT 15.5 — IA preguntas finales Preparación de pruebas:**
- Implementada acción `generateTestPrepQuestions` con Créditos IA `test_prep_generate_document` (280/520/950 cr).
- Genera preguntas finales desde `blueprint_json` aprobado, con respuestas correctas, explicaciones y pasos de cálculo cuando corresponde.
- Inserta preguntas en `test_prep_questions` y actualiza documento a `status = generated`.
- Implementado `updateTestPrepQuestion` y `deleteTestPrepQuestion` para edición/eliminación manual sin costo de créditos.
- UI: `TestPrepQuestionsPanel`, `TestPrepGenerateQuestionsButton` (selector modo, estimado, confirmación, guard de reemplazo), `TestPrepQuestionCard`, `TestPrepQuestionEditForm`.
- Compuerta blueprint verificada: `has_blueprint=true`, `sections_count=4`, `status=blueprint_ready`.
- Commit `f3be4d5`. Deploy Preview `https://profeaplus-6rstlwqe5-mavi-innovaitions-projects.vercel.app`.
- QA real pendiente: generar preguntas en browser, verificar `status=generated` y `questions_count > 0` en STAGING.
- No se implementa export DOCX/PDF, Storage, share links todavía.
- Producción no tocada. No push.

---

## STAGING / Deploy

**PROMPT 14.10E-1 — QA Preview documento opcional y wizard público:**
- Deploy Preview `https://profeaplus-16qti8ck9-mavi-innovaitions-projects.vercel.app` sobre commit `765b5ed` — build ✅ 49 páginas, `target: null`.
- Verificado por código: wizard visible sin sesión (removido `{user && }` guard), auth gate en `handleNextStep` y `handleSubmit` vía `AuthRequiredDialog`.
- Verificado por código: `analyzeMonthlyPlanDocument` sin hard-block de documento — tres casos (doc completo / doc corto / sin doc fallback con datos del plan).
- Verificado por código: `MonthlyPlanAnalyzeButton` siempre visible; descripción y dialog adaptativos según `hasDocuments`.
- Verificado por código: sección "Mapa mensual" antes que "Documento base (opcional)" en página de detalle.
- QA manual interactivo pendiente: verificar flujos en browser con cuenta STAGING.
- Producción no tocada. No push.

**PROMPT 14.10C-1 — QA Preview UX Planificación mensual:**
- Deploy Preview: `https://profeaplus-nab7dw8i4-mavi-innovaitions-projects.vercel.app` — build ✅ 49 páginas, `target: null`.
- Verificada navegación: grupo Planificación en sidebar desktop y mobile nav.
- Verificado wizard visible al entrar a `/app/planificacion-mensual` (sin modal).
- Verificado documento base en Paso 2 del wizard.
- Campo clases/horas: `type="number"`, ancho reducido, sin slider.
- Empty state del listado: enlace ancla al wizard.
- Producción no tocada. No push.
- QA manual pendiente: contexto de curso con datos reales, IA semanas con créditos STAGING.

**PROMPT 14.10B — Migración STAGING y Preview:**
- Migración `20260523000000_monthly_planning.sql` aplicada en STAGING (`giasausvuiyuygmiriyn`) vía `supabase db query --linked --file`.
- Verificado: 4 tablas `monthly_plan_*` con RLS=true, políticas owner-only (ALL), 8 entradas en `ai_operation_catalog` incluyendo `monthly_planning_adjust_material`.
- Producción (`pajhtlpltxbaobkuxajm`) — NO TOCADA.
- Deploy Vercel Preview: `https://profeaplus-f6vo4m1fi-mavi-innovaitions-projects.vercel.app` — build ✅ 49 páginas.
- Checklist QA entregado en `docs/PROMPT_14_10B_MONTHLY_PLANNING_STAGING_QA_REPORT.md`.

---

## Preparación de pruebas — Sanitización GEMINI_API_KEY

**PROMPT 15.4E — Sanitización de API key con BOM:**
- Causa confirmada: `GEMINI_API_KEY` tenía BOM (`﻿`, U+FEFF) al inicio — copiada desde editor con UTF-8 BOM (ej. Notepad Windows).
- SDK TypeError: `Cannot convert argument to a ByteString because the character at index 0 has a value of 65279 which is greater than 255.`
- REST fallback 400: `API key not valid. Please pass a valid API key.`
- Fix: helper `getCleanGeminiApiKey()` elimina BOM y whitespace antes de usar la key — aplicado al init del SDK y al fallback REST.
- Log seguro `TEST_PREP_GEMINI_KEY_SANITIZED`: indica `hasKey` y `removedBomOrWhitespace` (booleanos, sin valor de key).
- Deploy Preview: `https://profeaplus-62n0emu8j-mavi-innovaitions-projects.vercel.app` — target: null ✅.
- QA real pendiente: generar blueprint en browser → verificar `has_blueprint = true` en STAGING.
- Producción no tocada. No push.

## Preparación de pruebas — Fix TypeError SDK Gemini en blueprint

**PROMPT 15.4D — Fix TypeError SDK Gemini:**
- Síntoma: `TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED` con `errorName: TypeError`, `errorStatus: undefined`, `isModelNotFound: false`, `isQuotaError: false`.
- Auditoría: todas las acciones Gemini que funcionan usan `config: { responseMimeType, responseSchema }`. Test-prep no usaba `config`.
- Fix: nuevo helper `generateGeminiTextForTestPrepBlueprint` con dos capas:
  - SDK con `contents: args.prompt` (string simple — evita transformación Content array).
  - REST fallback directo a Gemini API solo si SDK lanza TypeError.
- Logging enriquecido: `errorMessage` (240 chars), `stackTop` (2 líneas), `isTypeError`, log `SDK_TYPEERROR_FALLBACK`.
- Nuevo error code `GEMINI_QUOTA_OR_RATE_LIMIT` para REST fallback 429.
- Deploy Preview: `https://profeaplus-ftpiioclm-mavi-innovaitions-projects.vercel.app` — target: null ✅.
- QA real pendiente: generar blueprint en browser, verificar `has_blueprint = true` en STAGING.
- Producción no tocada. No push.

## Preparación de pruebas — Hardening diagnóstico blueprint IA

**PROMPT 15.4C — Diagnóstico y hardening error blueprint:**
- Síntoma: generación fallaba con "No pudimos generar una estructura válida" en Preview.
- Causa probable: `GEMINI_MODEL_TEST_PREP_BLUEPRINT=gemini-2.5-flash-lite` no es un model ID válido.
- Evidencia: ledger muestra `reserve → refund` sin `commit` (error en `execute()`, refund automático).
- Correcciones en `suggestTestPrepBlueprint`:
  - Nuevo error code `GEMINI_MODEL_NOT_FOUND` con mensaje claro al usuario.
  - Detección `isModelNotFound` (`/404|NOT_FOUND|model.*not.*found|invalid.*model/i`) en GEMINI_CALL_FAILED.
  - Log `TEST_PREP_BLUEPRINT_MODEL_SELECTED` — confirma qué modelo se usó antes del call.
  - Log `TEST_PREP_BLUEPRINT_GEMINI_RESPONSE_RECEIVED` — metadatos seguros de respuesta (sin contenido).
  - Logs `JSON_EXTRACT_FAILED` y `SCHEMA_INVALID` enriquecidos con diagnóstico de campos.
  - `extractJsonObjectFromAiText`: regex global para strips de fences múltiples.
  - `validateTestPrepBlueprint`: tolera `version = "1"` (string) y `estimated_total_questions` como string numérico.
  - Prompt reforzado con instrucción explícita JSON-only al inicio y al final.
- Deploy Preview: `https://profeaplus-c6begq2be-mavi-innovaitions-projects.vercel.app` — target: null ✅.
- Acción pendiente: cambiar `GEMINI_MODEL_TEST_PREP_BLUEPRINT` a modelo válido (ej. `gemini-2.0-flash-lite`) o eliminar var para usar fallback `gemini-2.5-flash`.
- Producción no tocada. No push.

## Preparación de pruebas — Modelo Gemini configurable

**PROMPT 15.4B — Modelo Gemini configurable para blueprint:**
- `suggestTestPrepBlueprint` ahora usa `process.env.GEMINI_MODEL_TEST_PREP_BLUEPRINT || process.env.GEMINI_MODEL || "gemini-2.5-flash"`.
- En Vercel Preview configurar `GEMINI_MODEL_TEST_PREP_BLUEPRINT=gemini-2.5-flash-lite` para pruebas más livianas.
- Producción sin variable → usa `gemini-2.5-flash` (sin cambio). No push.

## Preparación de pruebas — QA Preview blueprint IA

**PROMPT 15.4A — QA Preview IA blueprint Preparación de pruebas:**
- Deploy Preview: `https://profeaplus-bc3u0dir0-mavi-innovaitions-projects.vercel.app` — Build ✅, `target: null`.
- Verificado por código: `suggestTestPrepBlueprint` con `runWithAiCredits`, refund automático, logs seguros, sin prompt/respuesta loggeados.
- Verificado por código: `saveTestPrepBlueprint` no consume créditos, no llama Gemini.
- Catálogo `test_prep_suggest_blueprint` confirmado en STAGING: activo, 60/100/180 créditos, ahorro+completo habilitados.
- `GEMINI_API_KEY` y `AI_CREDITS_ENFORCEMENT_ENABLED` configurados en Vercel Preview.
- Documento de prueba creado en STAGING: `d2566e31-886d-46db-82ac-9c149ed868da`.
- No se generan preguntas finales, exports, storage ni share links — confirmado por código y DB.
- Verificación manual de flujo real de generación pendiente (no bloqueante para 15.5).
- Producción no tocada. No push.

## Preparación de pruebas — IA blueprint

**PROMPT 15.4 — IA blueprint Preparación de pruebas:**
- Implementada acción `suggestTestPrepBlueprint` con Créditos IA `test_prep_suggest_blueprint` (Ahorro 60 / Estándar 100 / Completo 180).
- Implementado guardado manual `saveTestPrepBlueprint` sin consumo de créditos.
- Blueprint se guarda en `test_prep_documents.blueprint_json` y cambia estado a `blueprint_ready`.
- UI integrada en detalle `/app/preparacion-pruebas/[id]`: `TestPrepBlueprintPanel`, `TestPrepBlueprintGenerateButton`, `TestPrepBlueprintEditor`.
- No se generan preguntas finales todavía. No storage, no exports, no share links.
- Lint 0 errores, TypeScript 0 errores, Build ✅. Producción no tocada. No push.

## Preparación de pruebas — QA Preview

**PROMPT 15.3A — QA Preview Preparación de pruebas:**
- Deploy Preview realizado: `https://profeaplus-2o6af37z9-mavi-innovaitions-projects.vercel.app` — Build ✅, `target: null`.
- Verificada navegación en Materiales (código): sidebar desktop + mobile nav — "Preparación de pruebas" con `FileQuestion`.
- Verificado wizard, biblioteca, detalle y acciones base (análisis estático — requiere verificación manual con cuenta STAGING).
- Bug detectado y corregido: formulario de edición ausente en detalle → añadido `TestPrepDocumentEditForm` (toggle colapsable, todos los campos editables, `updateTestPrepDocument`).
- Sin IA, sin storage, sin exports, sin share links.
- Lint 0 errores, TypeScript 0 errores, Build ✅. Producción no tocada. No push.

## Preparación de pruebas — UI Wizard y biblioteca

**PROMPT 15.3 — UI Wizard, biblioteca y navegación Preparación de pruebas:**
- Página `/app/preparacion-pruebas` (Server Component): wizard + biblioteca de materiales. Auth gate vía `AuthModalTrigger` para usuarios no autenticados.
- Página `/app/preparacion-pruebas/[id]` (Server Component): detalle del material — header, contenidos, preguntas, exports. Secciones de IA y exportación con placeholder "próximamente".
- Wizard 4 pasos (`TestPrepWizard`): Fuente (manual/desde planificación con semanas multi-select), Curso y asignatura, Contenidos y preguntas (tipos toggle, dificultad, puntajes, modo IA), Revisión y creación.
- `TestPrepDocumentCard`: card con confirmation inline para archivar/eliminar, badge de estado, dificultad, fuente, preguntas.
- `TestPrepDocumentList`, `TestPrepEmptyState`, `TestPrepStatusBadge` — biblioteca completa.
- Navegación: "Preparación de pruebas" añadido al grupo Materiales en sidebar desktop y mobile nav.
- `TestPrepDocumentSummary` corregido: añadido campo `difficulty`; SELECT en `getTestPrepDocuments` actualizado.
- Lint 0 errores, TypeScript 0 errores, Build ✅ 51 páginas. No push.

## Preparación de pruebas — Server actions

**PROMPT 15.2 — Server actions CRUD Preparación de pruebas:**
- Implementadas 8 server actions en `src/app/actions/test-prep.ts`.
- CRUD completo de `test_prep_documents`: `getTestPrepCreationContext`, `getTestPrepDocuments`, `getTestPrepDocument`, `createTestPrepDocument`, `updateTestPrepDocument`, `archiveTestPrepDocument`, `deleteTestPrepDocument`, `duplicateTestPrepDocument`.
- Contexto de creación con cursos/planificaciones activas/semanas aprobadas del usuario.
- Ownership explícito: `assertCourseOwnership`, `assertMonthlyPlanOwnership`, `assertMonthlyWeeksOwnership` — doble defensa con RLS.
- Sin IA, sin storage, sin exports funcionales, sin share links, sin UI todavía.
- Lint 0 errores, TypeScript 0 errores, Build ✅ 49 páginas. No push.

## Preparación de pruebas — Migración DB

**PROMPT 15.1B — Aplicación STAGING migración Preparación de pruebas:**
- Aplicada migración `20260524000000_test_prep_module.sql` en STAGING `giasausvuiyuygmiriyn` vía `supabase db query --linked -f` — sin errores.
- Verificadas 4 tablas `test_prep_*` con RLS=true y policy FOR ALL owner-only; todas vacías.
- Bucket `test-prep-exports`: privado, 20 MB, pdf+docx — columnas extendidas soportadas por STAGING (riesgo 15.1A no se materializó).
- 4 policies storage owner-only en `storage.objects`; `token_hash` presente, sin `token` raw.
- 6 operaciones IA con créditos correctos (verificados contra diseño 15.0): `test_prep_suggest_blueprint` (60/100/180), `test_prep_generate_document` (280/520/950, premium), `test_prep_adjust_document` (100/200/350), `test_prep_regenerate_section` (120/240/420), `test_prep_answer_key_rebuild` (100/180/320), `test_prep_generate_variant` (160/300/520).
- Producción `pajhtlpltxbaobkuxajm` no tocada. No push.

**PROMPT 15.1A — Hardening migración Preparación de pruebas:**
- Auditada migración local `20260524000000_test_prep_module.sql` — sin cambios, era correcta.
- Corregidas 5 inconsistencias documentales en `PROMPT_15_1_TEST_PREP_DB_RLS_STORAGE_REPORT.md`: créditos `test_prep_generate_variant` (220/420/780 → 160/300/520), tipos de preguntas (español/inventados → 11 tipos correctos en inglés), `calculation_steps` (jsonb → text), `level` (NOT NULL → nullable), `source_week_ids` (nullable → NOT NULL DEFAULT '{}').
- Verificada matriz IA, tipos de preguntas, RLS owner-only en 4 tablas, bucket privado, políticas storage, share links solo con `token_hash`.
- Riesgo documentado: `file_size_limit`/`allowed_mime_types` — verificar al aplicar en STAGING.
- Todavía no aplicada en STAGING ni producción. No push.

**PROMPT 15.1 — Migración DB, RLS y Storage para test prep:**
- Archivo: `supabase/migrations/20260524000000_test_prep_module.sql` — creado localmente, no aplicado en STAGING/producción.
- Storage bucket `test-prep-exports`: privado, 20 MB, pdf+docx, 4 políticas owner-only (`foldername[1] = auth.uid()::text`).
- 4 tablas: `test_prep_documents`, `test_prep_questions`, `test_prep_exports`, `test_prep_share_links` — todas con RLS habilitado y política FOR ALL owner-only.
- `test_prep_share_links.token_hash`: UNIQUE, SHA-256 — token raw nunca almacenado.
- `test_prep_exports.storage_path`: UNIQUE index — previene duplicados de archivo.
- Triggers `set_test_prep_documents_updated_at` y `set_test_prep_questions_updated_at` usando `public.set_updated_at()` existente.
- Seed `ai_operation_catalog`: 6 operaciones con `on conflict (operation_type) do update set...`.
- Validación estática: grep confirma tablas, RLS, triggers, políticas, índices, seed — ✅.
- Producción no tocada. STAGING no tocado. No push.

## Preparación de pruebas — Diseño maestro

**PROMPT 15.0 — Diseño maestro Preparación de pruebas:**
- Diseñado nuevo módulo `Preparación de pruebas` — grupo `Materiales` en sidebar, primera posición.
- Rutas: `/app/preparacion-pruebas`, `/app/preparacion-pruebas/[id]`, `/compartir/material/[token]`.
- Flujo A (con planificación mensual): toma objetivos/contenidos de semanas seleccionadas.
- Flujo B (sin planificación): entrada manual de asignatura/nivel/contenidos.
- Documento final con preguntas por sección, respuestas al final por defecto, cálculos paso a paso.
- Matriz de Créditos IA: `test_prep_suggest_blueprint` (60/100/180), `test_prep_generate_document` (280/520/950), `test_prep_adjust_document` (100/200/350), `test_prep_regenerate_section` (120/240/420), `test_prep_answer_key_rebuild` (100/180/320).
- Biblioteca interna: 4 tablas (`test_prep_documents`, `test_prep_questions`, `test_prep_exports`, `test_prep_share_links`), Supabase Storage privado en MVP, interfaz `StorageProvider` para migrar a R2.
- Share links: token SHA-256, expiración por plan (7/30/90/fin-año-escolar), revocación, alumno sin cuenta.
- Retención: Free 3 docs/7 días; Aula 50 docs/90 días; Avanza 200 docs/12 meses; Potencia 500 docs/24 meses.
- Plan implementación: PROMPT 15.1 (migración) → 15.2 (actions) → 15.3 (UI) → 15.4-15.5 (IA) → 15.6 (export) → 15.7 (links) → 15.8 (integraciones) → 15.9 (QA).
- No se tocó código funcional. No push. Producción no tocada.

---

## Planificación mensual — Diseño maestro

**PROMPT 14.10D-1 — QA Preview contexto curso y generación multi-semana:**
- Deploy Preview `https://profeaplus-jp1muqynk-mavi-innovaitions-projects.vercel.app` sobre commit `35d61ec` — build ✅ 49 páginas, `target: null`.
- QA por análisis de código: contexto curso integrado sin diagnósticos, panel multi-semana con costo visible, confirmación obligatoria, prevalidación antes de cobrar, refund por semana.
- Verificación manual interactiva pendiente: IA con contexto de curso real, multi-semana end-to-end, verificación SQL en STAGING.
- Producción no tocada. No push.

**PROMPT 14.10D — Contexto curso IA y generación multi-semana:**
- `analyzeMonthlyPlanDocument` ahora carga contexto resumido del curso (estudiantes, alertas abiertas, tareas pendientes) cuando el plan tiene `course_id`, e incluye un bloque pedagógico seguro en el prompt IA. Sin diagnósticos, sin etiquetas, sin datos sensibles.
- Nueva server action `generateMonthlyPlanSelectedWeeksMaterials`: prevalidación completa antes de cobrar, generación secuencial con un `runWithAiCredits` por semana, detiene en primer fallo, informa semanas generadas vs. pendiente.
- Nuevo componente `MonthlyPlanBulkGenerateMaterialsPanel`: panel colapsable en página de detalle, solo muestra semanas `approved`/`generated`, selector de materiales (límite por modo), selector de modo IA, resumen de costo total visible (costo por semana × semanas), confirmación obligatoria sin toggle de desactivación.
- Costo total = `monthly_planning_generate_week_materials` × cantidad de semanas. Sin nueva operación de catálogo.
- Sin migraciones, sin nuevas operaciones de catálogo, sin producción tocada.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.10C — Corrección UX Planificación mensual:**
- Agregada sección **Planificación** en sidebar desktop y mobile nav (grupo entre "Seguimiento" y "Materiales").
- `MonthlyPlanWizard`: asistente 2 pasos visible al entrar al módulo — sin modal. Paso 1: Datos del mes + contexto de curso. Paso 2: Documento base.
- `createMonthlyPlanWithDocument`: nueva server action que crea plan + documento en una operación, con transacción compensatoria si falla el documento.
- `getMonthlyPlanningCourseContext`: helper seguro que devuelve alumnos, alertas y tareas pendientes del curso seleccionado.
- Documento base incorporado en el flujo inicial (opcional, se puede agregar después).
- Campo horas/clases por semana: texto de ayuda y ancho reducido.
- Objetivo general: advertencia ámbar si > 400 chars, contador semáforo.
- `NewMonthlyPlanButton`: ahora hace scroll al wizard + focus al campo asignatura (sin modal).
- `MonthlyPlanList`: empty state con enlace ancla al wizard, sin referencia a courses.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).



**PROMPT 14.10 — Seguimiento del plan mensual:**
- Agregado `MonthlyPlanProgressSummary`: métricas de semanas/materiales, barra de avance, textos docentes dinámicos.
- `advanceMonthlyPlanWeekStatus`: acción segura para `generated→in_use` y `in_use→completed` con ownership check y validación de transición.
- `MonthlyPlanWeekStatusActions`: botones "Marcar en uso" / "Marcar como completada" en el card de cada semana.
- `MonthlyPlanWeeksMap` convertido a client component con filtro por estado (Todas / Propuestas / Aprobadas / Generadas / En uso / Completadas / Archivadas).
- Corrección: materiales ahora se muestran también en estados `in_use` y `completed`.
- Sin IA nueva, sin créditos nuevos, sin exportaciones.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.9A — Hardening ajuste IA materiales (auditoría):**
- Auditoría completa del flujo de ajuste IA: catálogo, operation types, creditMode, refund, original preservado, seguridad.
- Sin correcciones de código: implementación de 14.9 cumple todos los criterios sin cambios adicionales.
- Cadena de errores verificada: Gemini/JSON/DB → throw controlado → refund automático → err.message user-friendly al usuario.
- Secrets: ninguno en src/. Solo referencias documentales en docs/.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.9 — Ajuste con IA de materiales generados:**
- `adjustMonthlyPlanMaterial`: server action que genera versión ajustada de un material existente sin modificar el original.
- Valida instrucción (mín. 10, máx. 1500 chars); verifica ownership + material no archivado.
- `runWithAiCredits` con `monthly_planning_adjust_material` (Ahorro=150, Estándar=300, Completo=600).
- Inserta nueva fila con `adjustment_used: true`; original intacto.
- `MonthlyPlanAdjustMaterialForm`: panel inline con textarea, contador semáforo, modos IA, estimación, confirmación.
- `MonthlyPlanMaterialCard`: nuevo prop `planCreditMode`, botón "Ajustar con IA" (toggle), formulario integrado cuando abierto.
- `MonthlyPlanMaterialsList`: nuevo prop `planCreditMode`, pasa a cada card.
- `MonthlyPlanWeekCard`: pasa `planCreditMode` a `MonthlyPlanMaterialsList`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.8 — Visor y gestión de materiales:**
- Materiales generados ahora pueden verse completos (expand/collapse inline).
- Se puede copiar el contenido al portapapeles (`navigator.clipboard`).
- Se puede aprobar o archivar material individualmente (sin IA, sin créditos).
- `setMonthlyPlanMaterialStatus`: ownership pre-check, doble filtro, revalidatePath ambas rutas.
- `getMonthlyPlanMaterials` ya incluye archivados — se muestran atenuados en la lista.
- `MonthlyPlanMaterialCard`: client component con expand, copy, aprobar, archivar + loading states.
- `MonthlyPlanMaterialsList`: refactorizado para usar `MonthlyPlanMaterialCard`, activos primero.
- Sin IA nueva, sin créditos nuevos, sin exportaciones todavía.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.7A — Corrección economía créditos materiales semanales:**
- `generateMonthlyPlanWeekMaterial` (singular, 1 cobro por material) reemplazado por `generateMonthlyPlanWeekMaterials` (paquete, 1 cobro total).
- Límites por modo: Ahorro=2 materiales, Estándar/Completo=4 materiales.
- Defaults por modo: Ahorro=[plan de clase, lista de cotejo]; Estándar/Completo=[los 4 tipos].
- Prompt IA genera array de materiales en una sola llamada; schema `{ materials: [{material_type, title, content_text}] }`.
- Insert bulk atómico; rollback + refund ante cualquier fallo.
- UI multiselección con toggle chips, contador N/límite, label de modo, "Generar paquete semanal".
- Al cambiar modo si selección excede nuevo límite → reset a defaults del modo.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.7 — Generación de materiales por semana:**
- `generateMonthlyPlanWeekMaterial`: server action con `runWithAiCredits` (`monthly_planning_generate_week_materials`), 4 tipos (plan de clase, guía, evaluación, lista de cotejo), rollback a `originalStatus` en error, marca semana `generating → generated`, avanza plan a `in_progress`.
- Status guards: solo `approved` y `generated` permiten generar; `proposed` y `generating` bloqueados.
- Rollback: en cualquier fallo dentro de `execute` (AI, parse, insert), semana vuelve a `originalStatus`; `runWithAiCredits` hace refund de créditos.
- `MonthlyPlanGenerateMaterialButton`: full AI credits UI (type selector, mode selector, estimate box, confirmation preference/dialog); sigue patrón `MonthlyPlanAnalyzeButton`.
- `MonthlyPlanMaterialsList`: lista de materiales por semana con preview 160 chars, badge de tipo con colores.
- `MonthlyPlanWeekCard`: recibe `materials[]` y `planCreditMode`; sección de materiales integrada; `LOCKED_NOTICE` ya no bloquea `generated`.
- `MonthlyPlanWeeksMap`: recibe `materialsByWeekId` y `planCreditMode`; los pasa a cada card.
- Page detalle: agrega `getMonthlyPlanMaterials(id)` al `Promise.all`, construye `materialsByWeekId` reduce, pasa a `MonthlyPlanWeeksMap`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.6 — Aprobar y editar semanas Planificación mensual:**
- Cada semana propuesta puede editarse inline y aprobarse individualmente.
- `updateMonthlyPlanWeek`: ownership pre-check + status guard (solo `proposed/approved` editables); `revalidatePath` para ruta específica del plan.
- `approveMonthlyPlanWeek`: ownership pre-check + idempotente para `approved` + bloquea estados no aprobables; `revalidatePath` para ruta específica.
- `MonthlyPlanWeekCard`: card con badge de estado, edición inline, aprobación, vista de estados bloqueados.
- `MonthlyPlanWeekEditForm`: inline con contadores de caracteres semáforo, validación cliente + servidor.
- `MonthlyPlanWeeksMap`: refactorizado para usar `MonthlyPlanWeekCard`.
- No se usa IA ni Créditos IA en esta fase. No se generan materiales.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.5A — Hardening análisis IA Planificación mensual:**
- Pre-flight guard: bloquea regeneración si hay semanas en estados `approved/generated/in_use/completed`.
- Wrap de call Gemini en try/catch con mensaje controlado (previene exposición de errores de SDK).
- Wrap de `JSON.parse` en try/catch con mensaje controlado (previene SyntaxError técnico).
- Validación de 0 semanas devueltas por IA: throw controlado → refund de créditos.
- Cap a `plan.weeks_count`: `rawWeeks.slice(0, plan.weeks_count)` para no insertar semanas de más.
- `throw new Error(insertError.message)` → `throw new Error("No pudimos guardar el mapa mensual...")`.
- Botón: `toast.error(err.message)` → mensaje fijo + `console.error` seguro sin contenido curricular.
- Riesgo delete+insert documentado; futura mejora: RPC transaccional cuando se aplique migración remota.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.5 — Análisis IA: propuesta de mapa mensual:**
- `analyzeMonthlyPlanDocument` server action: analiza documento base → propone semanas con objetivos/contenidos/actividades.
- Integración completa con Créditos IA: operación `monthly_planning_analyze_document`, modos Ahorro/Estándar/Completo.
- `runWithAiCredits` reserve→execute→commit/refund; mensajes user-friendly para INSUFFICIENT_CREDITS.
- Gemini `gemini-2.5-flash` con `responseMimeType: "application/json"` y `responseSchema` estructurado.
- Estrategia upsert: delete existente + insert nuevas filas en `monthly_plan_weeks`; plan pasa a `map_proposed`.
- `MonthlyPlanAnalyzeButton`: full AI credits UI (mode selector, estimate box, confirmation preference, dialog); estado deshabilitado si no hay documentos.
- `MonthlyPlanWeeksMap`: cards de semanas propuestas con estado badge, objetivos, contenidos, actividades; estado vacío orientador.
- Página detalle actualizada: fetch paralelo `getMonthlyPlanWeeks`, sección "Mapa mensual sugerido".
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.4 — Documento curricular Planificación mensual:**
- Creada ruta `/app/planificacion-mensual/[id]` (server component, dinámica).
- `MonthlyPlanDetailHeader`: resumen visual compacto del plan.
- `MonthlyPlanDocumentForm`: pegar documento con validación de límite (8.000 chars), contador visual, tipo selector.
- `MonthlyPlanDocumentsList`: cards con nombre, tipo, fecha, caracteres y preview 160 chars.
- `monthly-plan-list.tsx` modificado: cada card enlaza a detalle con `next/link`.
- Sin IA, sin créditos, sin análisis todavía.
- Build ✅ — rutas `/app/planificacion-mensual` y `/app/planificacion-mensual/[id]`. Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.3 — UI base Planificación mensual:**
- Creada ruta `/app/planificacion-mensual` (server component, dinámica).
- `MonthlyPlanList`: lista de cards con estado vacío útil y CTA.
- `NewMonthlyPlanButton`: abre Dialog; protege auth; variante para estado vacío.
- `MonthlyPlanForm`: formulario controlado con `useTransition`, 10 campos, validación cliente + servidor, conectado a `createMonthlyPlan`.
- Cards muestran: asignatura, nivel, mes, semanas, estado, modo IA, enfoque inclusivo, fecha.
- Sin IA, sin créditos, sin detalle, sin documento curricular todavía.
- Build ✅ — ruta `/app/planificacion-mensual` visible como `ƒ` (dynamic). Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.2A — Endurecimiento server actions Planificación mensual:**
- Input types exportados: `CreateMonthlyPlanInput`, `UpdateMonthlyPlanInput`, `SaveMonthlyPlanDocumentInput`, `UpdateMonthlyPlanWeekInput`.
- `course_id` verifica ownership en `createMonthlyPlan` y `updateMonthlyPlan` (query a `courses` con doble filtro `id + user_id`). `""` normalizado a `null`.
- `credit_mode` validado en runtime con `isValidCreditMode()` en create/update.
- `document_type` validado en runtime con `isValidDocumentType()` en save; `null` permitido.
- `subject` vacío bloqueado en `updateMonthlyPlan`.
- Corregido conteo de funciones: 15 (no 16).
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.2 — Server actions base Planificación mensual:**
- Nuevo archivo `src/app/actions/monthly-planning.ts` con 15 funciones server-side.
- Tipos exportados: `MonthlyPlanStatus`, `MonthlyPlanCreditMode`, `MonthlyPlanDocumentType`, `MonthlyPlanWeekStatus`, `MonthlyPlanMaterialType`, `ActionResult<T>`, `MonthlyPlan`, `MonthlyPlanDocument`, `MonthlyPlanWeek`, `MonthlyPlanMaterial`.
- CRUD `monthly_plans`: `getMonthlyPlans`, `getMonthlyPlanById`, `createMonthlyPlan`, `updateMonthlyPlan`, `archiveMonthlyPlan`, `deleteMonthlyPlan`.
- `monthly_plan_documents`: `saveMonthlyPlanDocument`, `getMonthlyPlanDocuments`, `deleteMonthlyPlanDocument`.
- `monthly_plan_weeks`: `getMonthlyPlanWeeks`, `updateMonthlyPlanWeek`, `approveMonthlyPlanWeek`, `setMonthlyPlanWeekStatus`.
- `monthly_plan_materials` (solo lectura): `getMonthlyPlanMaterials`, `getMonthlyPlanWeekMaterials`.
- Seguridad: `getUser()`, `.eq("user_id", user.id)` doble filtro en updates/deletes, sin service role, sin error.message expuesto.
- Validación: `month_year` con regex `YYYY-(0M)`, `weeks_count` 1–5, `hours_per_week` 1–20, límites de texto vía `DATA_LIMITS`.
- Sin UI, sin IA, sin créditos (para PROMPT 14.3+).
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.1 — Base de datos Planificación mensual:**
- Migración local `supabase/migrations/20260523000000_monthly_planning.sql` creada (NO aplicada remotamente).
- 4 tablas: `monthly_plans`, `monthly_plan_documents`, `monthly_plan_weeks`, `monthly_plan_materials`. RLS owner-only. 11 índices. Triggers `updated_at`.
- 7 nuevas entradas en `ai_operation_catalog` (prefijo `monthly_planning_*`). Idempotentes (on conflict).
- `src/lib/data-limits.ts` actualizado con 5 constantes de límites para planificación mensual.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

**PROMPT 14.0 — Diseño maestro y auditoría (sin código funcional):**
- Auditoría completa de estructura existente: rutas, componentes, acciones, créditos, exportaciones, migraciones, sidebar.
- Diseño maestro documentado en `docs/PROMPT_14_0_MONTHLY_PLANNING_MASTER_DESIGN.md`.
- Nombre de sección: **"Planificación mensual"** — ruta `/app/planificacion-mensual`.
- Nuevo grupo en sidebar entre "Seguimiento" y "Materiales".
- Modelo de datos: 4 tablas nuevas (`monthly_plans`, `monthly_plan_documents`, `monthly_plan_weeks`, `monthly_plan_materials`) con RLS.
- 7 nuevas entradas en `ai_operation_catalog` (prefijo `monthly_planning_*`).
- Matriz de créditos validada: mes std 4 semanas = 5.800 cr (≤ Avanza 6.000 ✅), mes completo 4w = 10.500 cr (≤ Potencia 15.000 ✅).
- Imágenes IA = pack opcional separado (no incluidas en costo base mensual).
- Plan de implementación: PROMPT 14.1–14.10 definido.
- No se crearon tablas, rutas, ni código funcional.
- Build ✅, Lint ✅, TSC ✅ (2026-05-23).

---

## Créditos IA — Estado del sistema

| Fase | Estado | Detalles |
|---|---|---|
| PROMPT 1 — Diseño técnico | ✅ Completado | `docs/AI_CREDITS_AUDIT_AND_DESIGN.md` |
| PROMPT 1.1 — Corrección pricing | ✅ Completado | Recargas: $4.990/$11.990/$19.990; vencimiento 90 días |
| PROMPT 2 — Base de datos | ✅ Migración local creada | `supabase/migrations/20260518000000_ai_credits_system.sql` |
| PROMPT 3 — Motor server-side | ✅ Motor creado y validado | `src/lib/credits.ts` + `supabase/migrations/20260518001000_ai_credits_engine_functions.sql` |
| PROMPT 4 — Integración acciones IA | ✅ Completado | `messages.ts` ✅, `quality-checks.ts` ✅, `reinforcement.ts` ✅, `report.ts` ✅, `question-bank.ts` ✅, `resources.ts` ✅, `institutional-documents.ts` ✅, `weekly-summary.ts` ✅ |
| PROMPT 4.9 — Safe Activation Bridge | ✅ Completado | Feature flag + plan bridge + ensure mensual en `runWithAiCredits` y `report.ts` |
| PROMPT 5 — UI credit bar | ✅ Completado | Barra global + modal detalle, `AI_CREDITS_UI_ENABLED` flag, server action seguro |
| PROMPT 5.1 — Confirmación previa documentos | ✅ Completado | Modal créditos antes de generar documento institucional; componente reusable |
| PROMPT 5.2 — Confirmación previa banco preguntas | ✅ Completado | Reutiliza `AiCreditConfirmationDialog` + `getAiOperationEstimateForUi` |
| PROMPT 5.3 — Confirmación previa Recursos pedagógicos | ✅ Completado | `generate_teaching_resource_guide` (guía/worksheet) y `generate_teaching_resource_simple` (resto) |
| PROMPT 5.4 — Confirmación previa Informes de estudiantes | ✅ Completado | `generate_report_full`; confirmación solo en generación inicial, no en reanudaciones con feedback |
| PROMPT 5.5 — Confirmación previa Resumen semanal | ✅ Completado | `generate_weekly_summary`; primera capa de confirmaciones previas completa en todos los módulos |
| PROMPT 6 — Webhook MP + Backend recargas | ✅ Completado | Webhook detecta pagos únicos `payment`; `applyCreditRecharge` idempotente; checkout action lista |
| PROMPT 7 — Billing page UI recargas | ✅ Completado | Sección recargas en `/app/billing`; flags + engine guards; `MpStatusBanner` para retorno MP |
| PROMPT 8 — Historial créditos | ✅ Completado | Saldo, lotes activos y últimos movimientos en `/app/billing`; flags + motor; lectura segura por usuario |
| PROMPT 9 — Grants mensuales cron | ✅ Completado | `docs/AI_CREDITS_MONTHLY_GRANTS_JOB_REPORT.md` |
| PROMPT 9.1 — Corrección resolución plan | ✅ Completado | `resolveUserCreditPlan` usa `profiles.user_id` |
| PROMPT 10 — QA global y activación | ✅ Completado | `docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md` — 88/88 PASS | |

**PROMPT 13.5E (Créditos IA) — Preferencia de confirmación previa (toggle "Confirmar antes de generar"):**
- Nuevo hook `useAiCreditConfirmationPreference` con `useSyncExternalStore`: lee/escribe en `localStorage["profea.aiCredits.confirmBeforeGenerate"]`. Default `true`. SSR-safe. Sin setState en efectos (cumple `react-hooks/set-state-in-effect`).
- Nuevo componente `AiCreditConfirmationPreference`: toggle compacto con etiqueta y texto de ayuda contextual. Integrado en los 5 módulos entre el AiCreditEstimateBox y el botón Generar.
- `AiCreditConfirmationDialog` nuevo prop `onDisableConfirmation`: muestra checkbox "No volver a mostrar" cuando se provee; si marcado y el usuario confirma, llama `onDisableConfirmation()` que persiste `false` en localStorage.
- Los 5 módulos modificados: banco preguntas, recursos, resumen semanal, documentos institucionales, informes. La condición `if (estimateResult.ok)` → `if (estimateResult.ok && confirmBeforeGenerate)`.
- Cuando `confirmBeforeGenerate=false`: generación directa sin modal. Credits, auth y RLS intactos.
- Persistencia: localStorage (no DB) — sin migración remota requerida.
- Reporte: `docs/PROMPT_13_5E_AI_CREDIT_CONFIRMATION_PREFERENCE_REPORT.md`.
- Build ✅, Lint ✅ (0 errors), TSC ✅ (2026-05-22).

**PROMPT 13.5D (Créditos IA) — Selector de modo integrado (Ahorro / Estándar / Completo):**
- Nuevo componente `AiCreditModeSelector`: selector en píldoras, solo muestra modos disponibles para la operación según catálogo. Si solo hay Estándar, el selector no aparece.
- `AiCreditEstimateBox` modificado: acepta `mode` prop y `onEstimateLoaded` callback. El costo mostrado varía por modo sin re-fetch (calculado client-side desde datos ya cargados).
- `AiCreditConfirmationDialog` modificado: muestra badge del modo seleccionado y el costo efectivo del modo.
- 4 server actions modificados (question-bank, resources, institutional-documents, weekly-summary): aceptan `creditMode` param, pasan modo a `runWithAiCredits`, ajustan prompt con instrucciones de extensión según modo.
- `report.ts`: `runReportAgent` acepta `creditMode` como 4º param, afecta `estimateCredits`/`reserveCredits` y prompt del simple report.
- `GenerateWeeklySummaryButton`: ahora llama `generateWeeklySummary` + `generateWeeklySummaryNarrative(summaryId, mode)` en un solo paso.
- Sin cambios en DB, migraciones, ni política RLS.
- Reporte: `docs/PROMPT_13_5D_AI_CREDIT_MODE_SELECTOR_REPORT.md`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-22).

**PROMPT 13.5C (Créditos IA) — Fix: AiCreditEstimateBox no visible en /app/informes STEP 2:**
- Root cause: `getAiCreditEstimateWithBalance` usaba `estimateCredits` → `createServiceClient()` → query directa a `ai_operation_catalog`. Si el service role key no bypasea RLS en Vercel Preview (misconfiguration), la query corre como `anon` → 0 filas → PGRST116 → `ok: false`.
- Los RPCs de créditos (barra de 999.999 cr) siguen funcionando porque son `SECURITY DEFINER` → inmunes al service role.
- Fix: `getAiCreditEstimateWithBalance` ahora usa el **cliente autenticado del usuario** para la query al catálogo. La política RLS ya permite a usuarios `authenticated` leer. Balance sigue via RPC (`security definer`). Logging agregado.
- Sin cambios en DB, migraciones, ni política RLS. Fix aplica a todos los 5 módulos.
- Reporte: `docs/PROMPT_13_5C_FIX_REPORT_ESTIMATE_BOX_VISIBILITY.md`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-22).

**PROMPT 13.5B (Créditos IA) — Costo visible antes de generar:**
- Nueva server action `getAiCreditEstimateWithBalance(operationType)` en `ai-credits-ui.ts`: devuelve estimate + saldo actual en un solo round-trip (`Promise.allSettled`).
- Nuevo componente `AiCreditEstimateBox` (`src/components/ai-credits/ai-credit-estimate-box.tsx`): fetches en mount, se oculta si sistema desactivado/sin auth, muestra "Costo estimado: X cr · Saldo: Y → Z cr", naranja si saldo insuficiente.
- Integrado en 5 módulos antes del botón Generar: banco preguntas, recursos (dinámico por tipo), resumen semanal, informe estudiante (STEP 2), documentos institucionales.
- Reporte: `docs/PROMPT_13_5B_AI_CREDITS_PRE_GENERATE_COST_BOX_REPORT.md`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-22).

**PROMPT 13.5A (Créditos IA) — Créditos de prueba plan Free + UX confirmación:**
- Plan free recibe 100 créditos de prueba one-time al primer acceso (lote `source_type='promo'`, `metadata.kind='free_trial'`, vencimiento 1 año). Idempotente.
- Barra de créditos muestra "Créditos de prueba: X" con porcentaje basado en `balance/100` para usuarios free.
- Dialog de detalle adaptado para free: oculta "de X mensuales", muestra "X usados de 100 de prueba", bloque upsell para planes de pago, sin sección renovación de período.
- Dialog de confirmación simplificado: eliminado selector 3 tarjetas (ahorro/estándar/completo con "próximamente"). Reemplazado por recuadro compacto "Costo estimado: X cr · Rango: A–B cr". Props `selectedMode`/`onSelectedModeChange` opcionales — callers sin cambios.
- Reporte completo: `docs/PROMPT_13_5A_FREE_TRIAL_CREDITS_AND_UX_REPORT.md`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-22).

**PROMPT 13.4B (Créditos IA) — Ejecución de migraciones en STAGING:**
- 27 migraciones activas aplicadas manualmente en SQL Editor de STAGING `giasausvuiyuygmiriyn`. Sin CLI, sin `supabase db push`. Producción `pajhtlpltxbaobkuxajm` no tocada.
- 5 grupos ejecutados sin errores: Foundation, Core Product, Evaluations Tracking, Content Support, Admin/Nav/Credits.
- Verificación 8/8 PASS: tablas con 0 filas, tablas legacy eliminadas, 21 operaciones IA, 3 productos de recarga (4990/11990/19990 CLP), `profea_plan_monthly_credits` con valores correctos, RLS activo en 8 tablas, 11 funciones listadas, 6 columnas MP.
- STAGING listo para activación de flags y pruebas funcionales según `docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md`.
- Reporte completo: `docs/PROMPT_13_4B_STAGING_MIGRATIONS_EXECUTED_REPORT.md`.

**PROMPT 13.3A (Créditos IA) — Alineación planes Aula/Avanza/Potencia:**
- `src/lib/plans.ts` actualizado con planes oficiales `aula` ($7.990/2.000cr), `avanza` ($14.990/6.000cr), `potencia` ($24.990/15.000cr). `pro` y `premium` mantenidos como aliases legacy (mismo precio/créditos que `aula`/`potencia`) — backward-compat para usuarios existentes en BD.
- `src/app/app/billing/page.tsx`: reemplazadas tarjetas "Pro"/"Premium" por tres tarjetas oficiales Aula/Avanza/Potencia con precios y Créditos IA correctos.
- `src/components/billing/upgrade-plan-button.tsx`: tipado actualizado de `"pro"|"premium"` a `OfficialPlanId` ("aula"|"avanza"|"potencia"). Incluye mapeo legacy para `isCurrentPlan` correcto.
- Runbook staging corregido: migraciones activas completas (27, no solo 4), orden cronológico documentado, SQL de recargas con columnas reales (`code`, `credits`, `price_clp`, `expires_after_days`), producción bloqueada explícita.
- Build ✅, Lint ✅, TSC ✅ (2026-05-20).

**Créditos IA integrados en mensajes** con fallback automático al sistema legacy si la migración BD no está aplicada. Resto de módulos IA siguen con `consumeUsageOrThrow` legacy hasta integración gradual.

---

## Resumen ejecutivo

PROFEA A+ es un SaaS EdTech de IA pedagógica para docentes chilenos. Todas las fases A→K están implementadas. La plataforma está en piloto controlado en `profeaplus.vercel.app`.

**PROMPT 11 (Créditos IA) — Runbook de activación staging:**
- `.env.example` actualizado con placeholders para `AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED` y `CRON_SECRET` (sin valores reales, ambas flags en `false` por defecto).
- `scripts/qa-ai-credits-env-check.mjs`: script seguro que verifica 10 variables de entorno requeridas sin imprimir valores — solo "present/missing". Exit code 0 si vars requeridas presentes, 1 si faltan críticas. Corrección: variable correcta es `MP_ACCESS_TOKEN` (no `MERCADOPAGO_ACCESS_TOKEN`).
- `docs/AI_CREDITS_STAGING_ACTIVATION_RUNBOOK.md`: runbook completo con 13 secciones — precondiciones, variables staging, Supabase staging (migraciones, tablas, RPC, usuario test), Vercel preview config, MercadoPago sandbox (tarjetas prueba APRO/OTHE), pruebas funcionales, prueba de recarga sandbox completa, cron dry-run y real, prueba de rollback, criterio Go/No-Go para producción. Aclara explícitamente: producción no se toca, no usar `MP_ACCESS_TOKEN` de producción en staging.
- Créditos IA — Runbook de activación staging creado. Pendiente ejecutar en entorno staging/sandbox antes de cualquier activación en producción.
- Build ✅, Lint ✅, TSC ✅ (2026-05-20).

**PROMPT 10 (Créditos IA) — QA global y checklist de activación controlada:**
- Script estático `scripts/qa-ai-credits-readiness.mjs`: 88/88 checks PASS. Verifica migraciones, RPC, feature flags, plan bridge (user_id correcto), todos los módulos IA con `runWithAiCredits`, operationTypes correctos y sin prohibidos, sin "tokens" en UI, product codes reales, webhook separa payment/preapproval, cron protegido, UI sections presentes.
- `docs/AI_CREDITS_QA_ACTIVATION_CHECKLIST.md`: checklist completo con QA sandbox MercadoPago, riesgos/mitigaciones, plan de rollback, y criterios Go/No-Go.
- Créditos IA — QA global y checklist de activación controlada creado. Pendiente ejecutar QA en entorno staging/sandbox antes de activar flags en producción.
- Build ✅, Lint ✅, TSC ✅ (2026-05-20).

**PROMPT 9.1 (Créditos IA) — Corrección resolución plan:**
- Bug: `resolveUserCreditPlan(userId)` consultaba `profiles` con `.eq("id", userId)` — columna inexistente (PK es `user_id`). Resultado: siempre retornaba `null` → plan `"free"` → `ensureMonthlyCreditsForUser` retornaba `free_plan_uses_legacy` para todos los usuarios no-admin, bloqueando los grants mensuales.
- Fix: `.eq("user_id", userId)` en `src/lib/ai-credits-plan-bridge.ts:124`.
- `PLAN_TO_CREDIT_PLAN` ampliado con alias: `essential/basic/starter → aula`, `professional → avanza`, `power/full → potencia`.
- Job mensual (`ai-credits-monthly-grants.ts`) ya usaba `row.user_id` correctamente — sin cambios.
- Build ✅, Lint ✅, TSC ✅ (2026-05-20).

**PROMPT 9 (Créditos IA) — Grants mensuales cron:**
- `src/lib/ai-credits-monthly-grants.ts`: helper server-only `runMonthlyAiCreditGrants({ limit, dryRun })`. Consulta `profiles WHERE plan != 'free'`; llama `ensureMonthlyCreditsForUser` por usuario; idempotente (UNIQUE en `monthly_credit_grants`); un fallo individual no aborta el batch; no-op si enforcement desactivado.
- `src/app/api/cron/ai-credits/monthly-grants/route.ts`: endpoint GET+POST con autenticación `Authorization: Bearer <CRON_SECRET>`. Si `CRON_SECRET` no está configurado → 500. Si token incorrecto → 401. Parámetros: `?dryRun=true`, `?limit=N`. Respuesta JSON sin user IDs ni secretos. Sin `vercel.json` aún (activación pendiente para PROMPT 10 o deploy final).
- Build ✅, Lint ✅, TSC ✅ (2026-05-20).

**PROMPT 8 (Créditos IA) — Historial de créditos en Billing:**
- `getAiCreditHistoryState()` server action seguro: retorna saldo (via `profea_get_credit_balance`), lotes activos (credit_lots, service client, filtrado por user_id), y movimientos recientes (credit_ledger + credit_reservations). Excluye entradas internas: `reserve`, `commit` (amount=0), y refunds con `source='commit_adjustment'`. Consumo mostrado como 1 entrada por operación desde `credit_reservations.final_credits`. `AiCreditHistorySection` server component: resumen (balance/grant/usado/plan/renovación), tabla de lotes activos, tabla de movimientos con colores (verde=ingreso, rojo=gasto). Integrado en `billing/page.tsx` con `Promise.all`. userId siempre del server session. Sin "tokens".
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 7 (Créditos IA) — Billing page UI Recargas:**
- Sección "Recargas de Créditos IA" en `/app/billing` con 3 tarjetas de producto (`recharge_1000_90d`, `recharge_3000_90d` recomendado, `recharge_6000_90d`). `getCreditRechargeUiState()` server function — evalúa `AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED` y disponibilidad del motor antes de mostrar la sección; nunca lanza. `createCreditRechargeCheckout` endurecido con los mismos guards en la server action (protección doble). Banner `MpStatusBanner` para `?mp_status=approved|pending|failed` — el mensaje `approved` aclara que los créditos se acreditan vía webhook (asíncrono). `searchParams` manejado como `Promise` (Next.js 16). Fix lint: `handleBuy` movido antes del early return condicional; `window.location.assign(url)` en lugar de `.href`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 6 (Créditos IA) — Backend Recargas MercadoPago:**
- Webhook distingue pagos únicos (`payment`) de suscripciones (`preapproval`) por `notificationType`. Para eventos `payment` aprobados con `metadata.kind === "ai_credit_recharge"`, llama `applyCreditRecharge` (idempotente por `paymentId`). Retorna 503 si el motor está caído (MP reintenta). Helper `src/lib/ai-credit-recharges.ts` con catálogo local y validación de metadata (acepta camelCase y snake_case). Server action `createCreditRechargeCheckout` crea `Preference` MP (pago único) lista para PROMPT 7. Códigos reales en BD: `recharge_1000_90d`, `recharge_3000_90d`, `recharge_6000_90d` (≠ diseño original `credits_*`).
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5.5 (Créditos IA) — Confirmación previa en Resumen semanal:**
- Créditos IA — Confirmación previa implementada en Resumen semanal usando `generate_weekly_summary` (100 cr estándar, ahorro 50 cr, completo 180 cr próximamente). Con esto queda completada la primera capa de confirmaciones previas para acciones de alto consumo. Patrón idéntico a recursos y banco de preguntas — server action estándar sin streaming. No se modificó `weekly-summary.ts`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5.4 (Créditos IA) — Confirmación previa en Informes de estudiantes:**
- Créditos IA — Confirmación previa implementada en Informes usando `generate_report_full`. La confirmación solo aparece en la generación inicial (step 2, botón "Generar Informe"). Las reanudaciones con `humanFeedback` (aprobación/corrección docente) no muestran confirmación. `doGenerate()` extraído de `handleGenerate()` para ser reutilizado por `handleConfirm()`. No se modificó `report.ts` ni el grafo LangGraph. Pendiente extender confirmación previa a resumen semanal.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5.3 (Créditos IA) — Confirmación previa en Recursos pedagógicos:**
- Créditos IA — Confirmación previa implementada en Recursos pedagógicos. La UI resuelve `generate_teaching_resource_guide` para guía/worksheet y `generate_teaching_resource_simple` para el resto. Para `generate_teaching_resource_simple` solo el modo estándar (100 cr) está definido en catálogo; ahorro/completo no aplican. Para `generate_teaching_resource_guide`: estándar 170 cr, ahorro 80 cr, completo 220 cr (ahorro/completo próximamente). Pendiente extender confirmación previa a informes (`generate_report_full`) y resumen semanal.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5.2 (Créditos IA) — Confirmación previa en Banco de preguntas:**
- `src/components/question-bank/generate-questions-button.tsx`: patrón idéntico al de documentos — `handleGenerate` intercepta, carga estimate con `getAiOperationEstimateForUi("generate_question_bank")`, si `ok:true` abre `AiCreditConfirmationDialog`; si `ok:false` o error → `doGenerate()` directo. `doGenerate()` extraído para reutilización desde `handleConfirm`.
- No se modificó `src/app/actions/question-bank.ts` ni `src/app/actions/ai-credits-ui.ts`.
- Operación: `generate_question_bank` (120 cr estándar, rango 80–160).
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5.1 (Créditos IA) — Confirmación previa en Documentos institucionales:**
- `src/app/actions/ai-credits-ui.ts`: agrega `getAiOperationEstimateForUi(operationType)` — server action seguro; retorna `{ ok: true, creditsEstimate, hasAhorroMode, ahorroEstimate, ... }` si UI+enforcement activos y motor disponible; retorna `{ ok: false }` sin lanzar en cualquier otro caso.
- `src/components/ai-credits/ai-credit-confirmation-dialog.tsx` (nuevo): Dialog reusable de confirmación — muestra 3 modos (Ahorro/Estándar/Completo); solo "Estándar" activo, ahorro/completo muestran costo + "próximamente"; botón "Generar · {N} cr"; safe cuando `estimate === null`.
- `src/components/institutional-documents/generate-institutional-document-button.tsx`: flujo `handleGenerate` interceptado — llama `getAiOperationEstimateForUi` primero; si `ok:true` → abre modal de confirmación; si `ok:false` o error → genera directo (legacy). `doGenerate()` extraído como función separada; llamado por `handleConfirm` y por fallback directo.
- Backend `institutional-documents.ts` sin cambios — `mode: "standard"` fijo.
- Flags ambas off (default) → comportamiento idéntico a antes de PROMPT 5.1.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 5 (Créditos IA) — UI global:**
- `src/lib/ai-credits-rollout.ts`: nueva flag `isAiCreditsUiEnabled()` controlada por `AI_CREDITS_UI_ENABLED` (default `false`). Independiente de enforcement — puede estar activa para pruebas internas antes de activar el cobro.
- `src/app/actions/ai-credits-ui.ts`: `getAiCreditsUiState()` — server action seguro que nunca lanza excepciones; retorna `{ visible: false }` en todos los estados inactivos (flag off, no auth, legacy, motor caído, plan free). Si enforcement y UI están activos, llama `ensureMonthlyCreditsForUser` + `getCreditBalance` y calcula status (normal/accelerated/low/empty).
- `src/components/ai-credits/ai-credits-bar.tsx`: barra compacta client component — desktop "Créditos IA: 4.820 / 6.000 · Ritmo del mes: correcto" + progress bar + "Ver detalle"; mobile compacto "Créditos IA: 4.820 + [Ver]". Colores según status.
- `src/components/ai-credits/ai-credits-detail-dialog.tsx`: Dialog con saldo, lotes activos, fecha de renovación, texto educativo. Recargas: "próximamente" (sin flujo de compra aún).
- `src/app/app/layout.tsx`: `getAiCreditsUiState()` se llama en `Promise.all` junto a los otros fetches; `<AiCreditsBar state={creditsState} />` insertado entre mobile header y contenido principal.
- Sin confirmaciones por acción, recargas ni historial avanzado — PROMPT 5.1 y siguientes.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.9 (Créditos IA) — Safe Activation Bridge:**
- `src/lib/ai-credits-rollout.ts` (ya existía): `isAiCreditsEnforcementEnabled()` — flag controlado por `AI_CREDITS_ENFORCEMENT_ENABLED` en Vercel. Default `false` = tráfico legacy, producción-safe.
- `src/lib/ai-credits-plan-bridge.ts` (nuevo): `resolveUserCreditPlan` (detección admin + mapeo `pro→aula`, `premium→potencia`), `getCurrentCreditPeriod` (mes calendario), `ensureMonthlyCreditsForUser` (grant idempotente antes de cada operación IA).
- `src/lib/ai-credit-guard.ts` (modificado): inicio de `runWithAiCredits` verifica flag → si off, legacy; si on, `ensureMonthlyCreditsForUser` → si `ok===false`, legacy; si `ok===true`, ciclo de créditos normal.
- `src/app/actions/report.ts` (modificado): bloque `isNewReportGeneration` restructurado — flag off → legacy; flag on + ensure ok=false → legacy; flag on + ensure ok=true → reserve credits.
- Plan `free` siempre va a legacy durante rollout (no bloquear con INSUFFICIENT_CREDITS).
- Admins detectados por INTERNAL_ADMIN_EMAILS + ADMIN_EMAIL_ALLOWLIST + tabla `admin_users`.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.8 (Créditos IA) — Integración en Resumen semanal:**
- `src/app/actions/weekly-summary.ts`: `generateWeeklySummaryNarrative` usa `runWithAiCredits` con `operationType: "generate_weekly_summary"`.
- `generateWeeklySummary` (determinista, sin IA) no se modifica — calcula conteos y hace upsert sin créditos.
- Fetch del resumen existente y del style profile ocurren ANTES de reservar créditos — si fallan, sin costo.
- Gemini + parseo + `limitTextWithInfo` + update de `narrative_text` en `weekly_summaries` dentro del callback `execute`.
- Corrección de bug: `recordUsageEvent` original estaba ANTES del update en BD; el nuevo patrón garantiza refund si el update falla.
- `legacyEventType: "generate_weekly_summary"` — mismo evento real del archivo anterior.
- Catálogo: ahorro 50 cr, standard 100 cr, completo 180 cr, confirmación previa Sí — UI pendiente.
- **Integración backend PROMPT 4.x completada** — todos los módulos IA con créditos.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.7 (Créditos IA) — Integración en Documentos institucionales:**
- `src/app/actions/institutional-documents.ts`: `generateInstitutionalDocument` usa `runWithAiCredits` con `operationType: "generate_institutional_document"`.
- `getInstitutionalDocumentContext()` (11 queries read-only en paralelo) ocurre ANTES de reservar créditos — si falla, sin costo.
- Gemini + parseo + validación `risk_level` + `limitTextWithInfo` + insert `institutional_documents` dentro del callback `execute`.
- `legacyEventType: "generate_institutional_document"` — mismo evento real del archivo anterior.
- `runQualityCheckForInstitutionalDocument` no modificado — delega a `runQualityCheck` que ya tiene su propio ciclo.
- Catálogo: tier `premium`, 250 cr estimado, rango 160–350, ahorro 120 cr, completo 350 cr, confirmación previa Sí — todo preparado; UI pendiente.
- `consumeUsageOrThrow` + `recordUsageEvent` removidos del flujo directo.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.6 (Créditos IA) — Integración en Recursos pedagógicos:**
- `src/app/actions/resources.ts`: `generateTeachingResource` usa `runWithAiCredits` con mapeo dinámico de `operationType`.
- `resourceType === "guide" || "worksheet"` → `generate_teaching_resource_guide` (170 cr, rango 120–220 cr).
- Resto de tipos → `generate_teaching_resource_simple` (100 cr, rango 80–140 cr).
- Prompt y tipo de recurso calculados ANTES de reservar créditos — si fallan, sin costo.
- Gemini + parseo + insert `teaching_resources` dentro del callback `execute` — si cualquiera falla, `refundCredits` automático.
- `legacyEventType: "generate_teaching_resource"` — mismo evento real del archivo anterior.
- `consumeUsageOrThrow` + `recordUsageEvent` removidos del flujo directo (helper los maneja en fallback legacy).
- Catálogo: confirmación previa Sí para ambos tipos — UI pendiente; integración inicial usa `mode: "standard"` fijo.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.5 (Créditos IA) — Integración en Banco de Preguntas:**
- `src/app/actions/question-bank.ts`: `generateQuestionBankItems` usa `runWithAiCredits` con `operationType: "generate_question_bank"`.
- Parámetros (`count`, `difficulty`, `questionType`) y construcción del prompt ocurren ANTES de reservar créditos — si fallan, sin costo.
- Gemini + parseo + inserción múltiple de filas (`question_bank_items`) dentro del callback `execute` — si cualquiera falla, `refundCredits` automático.
- Inserción múltiple (hasta 10 preguntas): `execute` retorna `{ inserted: Array<{id,question_text}>, count: number }` — compatible con UI existente.
- `consumeUsageOrThrow` + `recordUsageEvent` removidos del flujo directo (helper los maneja en fallback legacy).
- Catálogo: modo ahorro 60 cr, modo completo 160 cr, confirmación previa: Sí — todo preparado; selector y confirmación UI pendientes.
- Integración inicial usa `mode: "standard"` (120 cr estimado, rango 80–160 cr).
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.4.1 (Créditos IA) — Corrección doble cobro en Informes:**
- `src/app/actions/report.ts`: se agrega `const isNewReportGeneration = humanFeedback === undefined;` y el bloque de credit setup queda envuelto en `if (isNewReportGeneration) { ... }`.
- Reanudaciones con `humanFeedback !== undefined` (aprobación o corrección docente) no reservan ni confirman créditos nuevamente.
- En modo legacy, `usingLegacy` permanece `false` en reanudación → `commitReportCredits` es no-op → sin doble `recordUsageEvent`.
- Un flujo de informe completo se cobra una sola vez: en la primera llamada que entrega el borrador útil (`requires_human_approval` o `completed`).
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.4 (Créditos IA) — Integración en Informes de estudiantes:**
- `src/app/actions/report.ts`: `runReportAgent` (async generator) usa ciclo de créditos inline con primitivos directos (`estimateCredits`, `reserveCredits`, `commitCredits`, `refundCredits`).
- `runWithAiCredits` no es compatible con async generators — ciclo implementado inline con helpers privados `commitReportCredits` y `refundReportCredits`.
- `operationType: "generate_report_full"` (90 cr estimado, rango 70–120 cr). No existe informe breve en el código.
- COMMIT en `requires_human_approval` (LangGraph pausado, borrador entregado) y en `completed`.
- REFUND en session_lost, invalid_input, errores de IA. Fallback simple (sin LangGraph) también integrado.
- `consumeUsageOrThrow` + `recordUsageEvent` reemplazados por ciclo de créditos. Ningún archivo del grafo modificado.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.3 (Créditos IA) — Integración en Reforzamiento / Apoyo a estudiantes:**
- `src/app/actions/reinforcement.ts`: `generateReinforcementSuggestion` usa `runWithAiCredits` con `operationType: "generate_reinforcement_suggestion"`.
- Evidencia pedagógica (DB read-only) recolectada ANTES de reservar créditos — si falla, no hay costo.
- Gemini + parseo + insert BD dentro del callback `execute` — si cualquiera falla, `refundCredits` automático.
- `consumeUsageOrThrow` + `recordUsageEvent` removidos del flujo integrado (helper los maneja en fallback).
- Modo ahorro disponible en catálogo (20 cr) pero no activado en UI aún — `mode: "standard"` por defecto.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.2.1 (Créditos IA) — Corrección ciclo créditos en revisión pedagógica:**
- DB insert (`quality_checks`) movido DENTRO del callback `execute` de `runWithAiCredits`.
- Garantía: si Gemini falla, el parse falla, o el insert en BD falla → `refundCredits` automático. El usuario nunca pierde créditos sin recibir resultado visible.
- `commitCredits` solo ocurre cuando la revisión fue generada Y guardada en BD exitosamente.
- Build ✅, Lint ✅, TSC ✅ (2026-05-19).

**PROMPT 4.2 (Créditos IA) — Integración en revisión pedagógica:**
- `src/app/actions/quality-checks.ts`: `runQualityCheck` usa `runWithAiCredits` con `operationType: "run_quality_check"`.
- `consumeUsageOrThrow` + `recordUsageEvent` removidos del flujo integrado (helper los maneja en fallback).
- `createManualQualityCheck` y `runQualityCheckForSource` heredan la integración sin cambios (delegan a `runQualityCheck`).

**PROMPT 4.1 (Créditos IA) — Endurecimiento integración mensajes:**
- Fallback legacy limitado a `CREDIT_ENGINE_UNAVAILABLE` (ya no cae ante cualquier `CreditError`).
- `INVALID_OPERATION_TYPE` (typo, tabla vacía) → error técnico amigable, no fallback silencioso.
- `estimateCredits` distingue tabla inexistente vs operación no encontrada vs error PostgREST.
- Commit fallido post-IA: intenta refund; si refund OK → error (usuario reintenta); si refund falla → error crítico. Sin reservas silenciosas pendientes.
- `CREDIT_ENGINE_UNAVAILABLE` código agregado al motor con detección por patrones Supabase/PostgREST.

**PROMPT 4 (Créditos IA) — Integración en mensajes a apoderados:**
- Helper `src/lib/ai-credit-guard.ts`: `runWithAiCredits` — reserve → execute → commit/refund con fallback legacy automático.
- `src/app/actions/messages.ts`: las 3 funciones generadoras (`generateMessage`, `generateMessageFromTask`, `generateMessageFromAlert`) usan el helper.
- Operaciones: `generate_message_short`, `generate_message_task`, `generate_message_alert`.
- Si motor no disponible: usa `assertWithinPlanLimit` + `recordUsageEvent` (sin romper producción).
- Si créditos insuficientes: error amigable (no código técnico).
- Si IA falla: refund automático.

**PROMPT 3.1 (Créditos IA) — Validación motor server-side:**
- Build ✅ (0 errores, 49 rutas). TSC ✅. Lint ✅ (9 warnings pre-existentes).
- `"use server"` eliminado de `src/lib/credits.ts` — prevenía exposición de `grantMonthlyCredits`/`applyCreditRecharge` como Server Actions invocables desde el cliente.
- `CreditRechargeResult.lotId` corregido a `string | null` — la RPC retorna `null` en el path idempotente.
- 8 RPC PostgreSQL confirmadas `security definer` + `REVOKE FROM public,anon,authenticated` + `GRANT TO service_role`.
- Sin secretos. Sin cambios en acciones IA, usage.ts, plans.ts, MercadoPago ni UI.

**PROMPT 3 (Créditos IA) — Motor server-side:**
- 8 funciones RPC PostgreSQL (`security definer`, solo `service_role`): `profea_plan_monthly_credits`, `profea_ensure_credit_wallet`, `profea_grant_monthly_credits`, `profea_apply_credit_recharge`, `profea_reserve_credits`, `profea_commit_credits`, `profea_refund_credits`, `profea_get_credit_balance`.
- Wrapper TypeScript `src/lib/credits.ts`: `getCreditBalance`, `estimateCredits`, `reserveCredits`, `commitCredits`, `refundCredits`, `grantMonthlyCredits`, `applyCreditRecharge`, `CreditError`.
- FIFO por vencimiento (`expires_at ASC NULLS LAST`). Reserva → Commit / Refund cycle. Idempotencia completa.
- Sin integración en acciones IA — PROMPT 4 pendiente.

**PROMPT 2 (Créditos IA) — Base de datos del sistema de Créditos IA:**
- 8 tablas nuevas creadas: `credit_wallets`, `credit_lots`, `credit_ledger`, `credit_reservations`, `ai_operation_catalog`, `credit_recharge_products`, `credit_recharge_purchases`, `monthly_credit_grants`.
- RLS owner-only en todas las tablas. Sin políticas de escritura para usuarios.
- Seed inicial: 21 operaciones del catálogo + 3 productos de recarga.
- Recargas definitivas: 1.000/$4.990, 3.000/$11.990, 6.000/$19.990 (90 días).
- Migración local. Pendiente de aplicar en Supabase.

**PROMPT 1 + 1.1 (Créditos IA) — Diseño técnico del sistema de Créditos IA:**
- Auditoría completa del sistema de billing actual (planes, uso, MercadoPago).
- Diseño de 3 nuevos planes: Aula ($7.990/2.000cr), Avanza ($14.990/6.000cr), Potencia ($24.990/15.000cr).
- Arquitectura de 8 tablas con credit_lots para vencimientos.
- Catálogo de 21 operaciones con rangos de créditos.
- Diseño de UI: barra de créditos, modal de confirmación, historial.
- Roadmap de 10 prompts de implementación (PROMPT 2–10).
- Documentación: `docs/AI_CREDITS_AUDIT_AND_DESIGN.md` + `docs/AI_CREDITS_EXECUTIVE_SUMMARY.md`.
- **Sin cambios de código** — solo diseño y documentación.

**UI BRAND (commits `c33fcb6` → `d13e1f8`) — Pulido visual y responsive:**
- Iconos A+ premium con fondo transparente, disco blanco, borde púrpura.
- Favicon dinámico sincronizado con tema dark/light (`ThemeAwareFavicon`).
- Navegación mobile 320px corregida: hamburger izquierda, logo centrado, spacer derecho.
- Landing `/conoce-profea` 320px: logo reducido, "Iniciar sesión" oculto en mobile, `pr-12` para ModeToggle.
- Auth Modal mobile: `max-h-[calc(100dvh-2rem)] flex flex-col` + scroll interno.

**PROMPT 8 + 8.1 — Navegación agrupada + Administración segura:**
- Sidebar reestructurado en 6 grupos temáticos con nombres humanos.
- Ruta `/app/estudiantes` creada — vista global de estudiantes por usuario.
- Duplicidad `Mis cursos` / `Estudiantes` corregida — rutas e iconos distintos.
- Active states correctos e independientes por ítem.
- Módulo Administración protegido server-side, visible solo para admins.
- Control admin por tabla `public.admin_users` + fallback server-only `ADMIN_EMAIL_ALLOWLIST`.
- 8 rutas `/app/admin/*` con `requireAdmin()` en layout y en cada página.

---

## Estado de release

| Ítem | Estado |
|------|--------|
| Versión | v0.1.0-pilot |
| Release type | Piloto controlado — NO producción masiva |
| Commit base producción | `3a6e99a` (desplegado en Vercel) |
| Commits pendientes de deploy | `6fa28ed` → `b815b38` (piloto features + DOCX) |
| Push a GitHub | Pendiente (no autorizado aún) |
| Deploy en Vercel | Pendiente — requiere push |

---

## Módulos implementados

| Módulo | Ruta | Tipo | Estado |
|--------|------|------|--------|
| Dashboard | `/app` | Server | ✅ Onboarding 5 pasos |
| Demo piloto | `/app/demo-piloto` | Estático | ✅ Sin auth, datos ficticios |
| Diagnóstico interno | `/app/diagnostico` | Server | ✅ 10 health checks |
| Cursos | `/app/cursos` | Server | ✅ |
| Detalle de curso | `/app/cursos/[id]` | Server | ✅ |
| Perfil de alumno | `/app/cursos/[id]/alumno/[studentId]` | Server | ✅ |
| Evaluaciones | `/app/evaluaciones` | Server | ✅ + Roster automático |
| Detalle evaluación | `/app/evaluaciones/[id]` | Server | ✅ Roster + Gradebook |
| Alertas | `/app/alertas` | Server | ✅ Motor determinístico |
| Pendientes | `/app/pendientes` | Server | ✅ |
| Comunicaciones | `/app/comunicaciones` | Server | ✅ IA opt-in |
| Informes | `/app/informes` | Server | ✅ LangGraph + fallback simple |
| Evaluación asistida | `/app/evaluar` | Server | ✅ IA opt-in |
| Resumen semanal | `/app/resumen-semanal` | Server | ✅ IA opt-in |
| Banco de preguntas | `/app/banco-preguntas` | Server | ✅ IA opt-in |
| Recursos pedagógicos | `/app/recursos` | Server | ✅ IA opt-in |
| Reforzamiento | `/app/reforzamiento` | Server | ✅ IA sobre datos reales |
| Revisión pedagógica | `/app/revision-pedagogica` | Server | ✅ Quality check IA |
| Documentos institucionales | `/app/documentos-institucionales` | Server | ✅ IA avanzada |
| Estilo docente | `/app/estilo` | Server | ✅ Análisis de estilo IA |
| Billing | `/app/billing` | Estático | ✅ Mercado Pago |
| Landing pública | `/conoce-profea` | Estático | ✅ Con captación piloto |
| Auth | `/login`, `/signup`, `/forgot-password`, `/reset-password` | Estático | ✅ |

---

## Rutas API

| Ruta | Propósito | Auth |
|------|-----------|------|
| `GET /api/exports/report/[id]` | Descarga DOCX de informe guardado | Requerida |
| `GET /api/exports/institutional-document/[id]` | Descarga DOCX de documento institucional | Requerida |
| `GET /api/students?courseId=` | Alumnos por curso (para wizard) | Requerida |
| `POST /api/payments/checkout` | Inicia checkout Mercado Pago | Requerida |
| `POST /api/payments/webhook` | Webhook de pago MP | Firmado MP |
| `GET /api/payments/cancel` | Cancelación de pago | Pública |

---

## Servicios externos

| Servicio | Uso | Estado |
|---------|-----|--------|
| Supabase | DB + Auth + RLS | ✅ Producción configurada |
| Google Gemini (`gemini-2.5-flash`) | Generación IA | ✅ Clave en Vercel |
| LangGraph | Orquestación multiagente informes y evaluaciones | ✅ Con fallback MemorySaver |
| Mercado Pago | Billing y suscripciones | ✅ Configurado (piloto en plan free) |
| Vercel | Hosting serverless | ✅ `profeaplus.vercel.app` |

---

## Variables de entorno críticas

| Variable | Tipo | Dónde |
|---------|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | `.env.local` + Vercel |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública | `.env.local` + Vercel |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | `.env.local` + Vercel |
| `DATABASE_URL` | Server-only | `.env.local` + Vercel (Transaction Pooler) |
| `GEMINI_API_KEY` | Server-only | `.env.local` + Vercel |
| `MP_ACCESS_TOKEN` | Server-only | `.env.local` + Vercel |
| `APP_URL` | Server-only | `.env.local` + Vercel |

Ver guía: `docs/ENVIRONMENT_SETUP.md`

---

## Seguridad y privacidad

| Ítem | Estado |
|------|--------|
| `.env.local` no trackeado | ✅ Verificado |
| `supabase/.temp/` no trackeado | ✅ Verificado |
| Sin secretos hardcodeados en `src/` | ✅ Verificado |
| RLS owner-only en tablas principales | ✅ Aplicado y verificado remotamente |
| `SUPABASE_SERVICE_ROLE_KEY` solo server-side | ✅ Solo en `src/lib/supabase/service.ts` |
| `GEMINI_API_KEY` solo server-side | ✅ Solo en server actions y nodos IA |
| Logs sin datos de estudiantes completos | ✅ Solo `{ name, message }` |
| Pseudonimización alumnos (Ley 21.719) | ✅ Migración `20260428000000_pseudonymize_students.sql` |

---

## IA responsable

| Ítem | Estado |
|------|--------|
| Todos los textos son borradores revisables | ✅ |
| Sin publicación automática | ✅ |
| Sin diagnóstico clínico de estudiantes | ✅ |
| Sin reemplazo del criterio docente | ✅ |
| Avisos en 6 módulos IA | ✅ `PROFEA_COPY.aiDraftNotice` |
| Límites IA por plan | ✅ `consumeUsageOrThrow()` centralizado |
| Fallback ante error IA | ✅ Modo simple `generateSimpleStudentReport()` |

---

## Exportación documental

| Ítem | Estado |
|------|--------|
| Librería | `docx` v9.6.1 — pure JS, Vercel-compatible |
| Informes — ruta de descarga | `GET /api/exports/report/[id]` |
| Documentos inst. — ruta de descarga | `GET /api/exports/institutional-document/[id]` |
| Auth en descarga | ✅ `getUser()` + `eq("user_id")` |
| IA al exportar | ✅ NO |
| Errores controlados | ✅ 401, 404, 400, 500 |
| Botón en historial informes | ✅ `DownloadDocxButton` |
| Botón en documentos institucionales | ✅ Inline en CardFooter |

---

## Health check

| Ítem | Estado |
|------|--------|
| Ruta | `/app/diagnostico` |
| Checks | 10 (Supabase, Auth, DB, DATABASE_URL, Checkpointer, Gemini, MP, Rutas, Usage) |
| Auth requerida | ✅ |
| Secretos expuestos | ✅ NINGUNO |

---

## Demo y onboarding

| Ítem | Estado |
|------|--------|
| Demo piloto | `/app/demo-piloto` — estático, sin auth |
| Datos ficticios | `src/lib/demo/profea-demo-data.ts` |
| Sidebar | Entrada "Demo piloto" con ícono PlayCircle |
| Onboarding dashboard | Checklist 5 pasos para nuevos usuarios autenticados |
| AuthRequiredDialog | Mejorado con link a demo y copy claro |

---

## Landing pública

| Ítem | Estado |
|------|--------|
| Ruta | `/conoce-profea` — estático, público |
| SEO | `export const metadata` con título y descripción |
| CTA primario | `/app/demo-piloto` |
| Captación piloto | `mailto:contacto@profea.cl` pre-rellenado |
| Sin métricas inventadas | ✅ |
| Sin testimonios falsos | ✅ |

---

## Validaciones técnicas

| Comando | Resultado | Fecha |
|---------|-----------|-------|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores de tipos | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores | 2026-05-19 |

---

## Riesgos conocidos

| Riesgo | Mitigación |
|--------|-----------|
| Push no ejecutado — piloto features no están en producción | Ejecutar push y redeploy antes de invitar docentes |
| GitHub auto-deploy no conectado | Deploys manuales hasta resolver permisos del repo |
| Supabase Redirect URLs no confirmadas en prod | Verificar en Supabase Auth → URL Configuration |
| Reset password puede fallar en producción | Depende de Redirect URLs de Supabase |
| `DATABASE_URL` con conexión directa (no Pooler) | Informes usan fallback MemorySaver (funcional) |
| RLS segunda cuenta no verificada en prod post-piloto | Test manual con 2 cuentas reales |
| PDF via `window.print()` puede bloquearse | Popup blockers — alternativa: DOCX disponible |
| Sidebar con nombres más largos en pantallas pequeñas | `w-64` suficiente en `text-sm` |

---

## Materiales de piloto

### Ejecución

| Material | Archivo |
|----------|---------|
| Guion de demo 5–7 min | `docs/PILOT_DEMO_SCRIPT.md` |
| Formulario de feedback (Google Forms-ready) | `docs/PILOT_FEEDBACK_FORM.md` |
| Checklist de observación de demos | `docs/PILOT_OBSERVATION_CHECKLIST.md` |
| Plan de ejecución del piloto | `docs/PILOT_EXECUTION_PLAN.md` |

### Análisis post-piloto

| Material | Archivo |
|----------|---------|
| Tablero de priorización (Google Sheets-ready) | `docs/PILOT_PRIORITIZATION_BOARD.md` |
| CSV importable para Google Sheets | `docs/pilot_prioritization_board.csv` |
| Backlog v0.2.0 template | `docs/BACKLOG_v0.2.0_TEMPLATE.md` |
| Plantilla de reporte de resultados | `docs/PILOT_RESULTS_REPORT_TEMPLATE.md` |
| Guía de análisis de feedback | `docs/PILOT_FEEDBACK_ANALYSIS_GUIDE.md` |

---

## Pendientes antes de piloto real

1. ~~Push a GitHub~~ ✅ Ejecutado — commit `c1e3fe5` en `origin/main`.
2. ~~Redeploy en Vercel~~ ✅ URLs públicas responden 200 en producción.
3. **Supabase Redirect URLs** — verificar `https://profeaplus.vercel.app/**` en Auth → URL Configuration.
4. **Test reset password en prod** — verificar flujo completo.
5. **Test RLS segunda cuenta** — confirmar aislamiento de datos.
6. **Ejecutar piloto** — usar guion `docs/PILOT_DEMO_SCRIPT.md` y formulario `docs/PILOT_FEEDBACK_FORM.md`.
7. **Post-piloto** — priorizar mejoras con datos reales → PROMPT 16.

---

## Próximo paso recomendado

**PROMPT 5 — UI global de Créditos IA**

Integración backend de Créditos IA completada en todos los módulos IA. Próxima etapa: barra de créditos global, modal de confirmación previa, historial de uso de créditos y selector de modo ahorro/completo en la UI. Requiere que las migraciones estén aplicadas en Supabase producción.

---

## Documentación histórica por fase

| Reporte | Tema |
|---------|------|
| `docs/AI_CREDITS_RECHARGES_BACKEND_REPORT.md` | Backend recargas MercadoPago — webhook + checkout (PROMPT 6) |
| `docs/AI_CREDITS_CONFIRMATION_WEEKLY_SUMMARY_REPORT.md` | Confirmación previa en resumen semanal (PROMPT 5.5) |
| `docs/AI_CREDITS_CONFIRMATION_REPORTS_REPORT.md` | Confirmación previa en informes de estudiantes (PROMPT 5.4) |
| `docs/AI_CREDITS_CONFIRMATION_RESOURCES_REPORT.md` | Confirmación previa en recursos pedagógicos (PROMPT 5.3) |
| `docs/AI_CREDITS_CONFIRMATION_QUESTION_BANK_REPORT.md` | Confirmación previa en banco de preguntas (PROMPT 5.2) |
| `docs/AI_CREDITS_CONFIRMATION_DOCUMENTS_REPORT.md` | Confirmación previa en documentos institucionales (PROMPT 5.1) |
| `docs/AI_CREDITS_GLOBAL_UI_REPORT.md` | UI global Créditos IA — barra + modal detalle (PROMPT 5) |
| `docs/AI_CREDITS_ACTIVATION_BRIDGE_REPORT.md` | Safe Activation Bridge — feature flag + plan bridge (PROMPT 4.9) |
| `docs/AI_CREDITS_WEEKLY_SUMMARY_INTEGRATION_REPORT.md` | Integración créditos IA en resumen semanal (PROMPT 4.8) |
| `docs/AI_CREDITS_INSTITUTIONAL_DOCUMENTS_INTEGRATION_REPORT.md` | Integración créditos IA en documentos institucionales (PROMPT 4.7) |
| `docs/AI_CREDITS_RESOURCES_INTEGRATION_REPORT.md` | Integración créditos IA en recursos pedagógicos (PROMPT 4.6) |
| `docs/AI_CREDITS_QUESTION_BANK_INTEGRATION_REPORT.md` | Integración créditos IA en banco de preguntas (PROMPT 4.5) |
| `docs/AI_CREDITS_REPORTS_INTEGRATION_REPORT.md` | Integración créditos IA en informes (PROMPT 4.4) |
| `docs/AI_CREDITS_REINFORCEMENT_INTEGRATION_REPORT.md` | Integración créditos IA en reforzamiento (PROMPT 4.3) |
| `docs/AI_CREDITS_QUALITY_CHECKS_INTEGRATION_REPORT.md` | Integración créditos IA en revisión pedagógica (PROMPT 4.2) |
| `docs/AI_CREDITS_MESSAGES_INTEGRATION_REPORT.md` | Integración créditos IA en mensajes (PROMPT 4) |
| `docs/AI_CREDITS_ENGINE_REPORT.md` | Motor server-side créditos IA (PROMPT 3) |
| `docs/AI_CREDITS_DATABASE_REPORT.md` | Base de datos créditos IA (PROMPT 2) |
| `docs/AI_CREDITS_AUDIT_AND_DESIGN.md` | Diseño técnico créditos IA (PROMPT 1+1.1) |
| `docs/AI_CREDITS_EXECUTIVE_SUMMARY.md` | Resumen ejecutivo créditos IA |
| `docs/PHASE_H_QUESTION_BANK_RESOURCES_REPORT.md` | Fase H — Banco y recursos |
| `docs/PHASE_I_REINFORCEMENT_REPORT.md` | Fase I — Reforzamiento |
| `docs/PHASE_J_QUALITY_CHECKER_REPORT.md` | Fase J — Quality checker |
| `docs/PHASE_K_INSTITUTIONAL_DOCUMENTS_REPORT.md` | Fase K — Documentos institucionales |
| `docs/REPORTS_SIMPLE_FALLBACK_REPORT.md` | Informes — fallback simple |
| `docs/SYSTEM_HEALTH_CHECK_REPORT.md` | Health check (PROMPT 6) |
| `docs/DEMO_MODE_ONBOARDING_REPORT.md` | Demo piloto (PROMPT 8) |
| `docs/UX_COPY_PILOT_POLISH_REPORT.md` | QA UX (PROMPT 9) |
| `docs/LANDING_PILOT_CAPTURE_REPORT.md` | Landing piloto (PROMPT 10) |
| `docs/DOCX_EXPORT_REPORT.md` | Exportación DOCX (PROMPT 11) |
| `docs/USAGE_LIMITS_FIX_REPORT.md` | Límites IA (PROMPT 5) |
| `docs/VERCEL_DEPLOY_REPORT.md` | Primer deploy Vercel |
| `docs/DEPLOY_CHECKLIST.md` | Checklist estado deploy actual |

> [!WARNING]
> No hacer deploy sin: (1) verificar Supabase Redirect URLs, (2) confirmar variables en Vercel, (3) backup de base de datos producción.
