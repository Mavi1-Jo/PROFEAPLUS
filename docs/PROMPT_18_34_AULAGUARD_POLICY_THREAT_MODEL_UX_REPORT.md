# PROMPT 18.34 — AulaGuard: política, threat model y UX

## 1. Objetivo
Crear la política canónica y el threat model de AulaGuard, definiendo su alcance educativo, límites por plan, matrices de riesgo y modelo de decisiones para sentar las bases documentales del control de costos y seguridad en Profe A+ antes de la implementación técnica.

## 2. Preflight
- **Rama:** `release/pilot-candidate-18-7`
- **Working tree:** Limpio antes de generar los documentos.

## 3. Inventario revisado
Se constató la existencia de operaciones con `operationKey`, planes (`FREE_TRIAL`, pago, institucional), limitadores iniciales en los adapters y esquemas de `cost-estimator`.

## 4. Nombre y definición de AulaGuard
- **Nombre funcional:** AulaGuard
- **Descriptor:** Protección inteligente del uso de IA en Profe A+
- **Nombre conceptual:** `aula_guard`
- Sistema compuesto por 12 capas independientes para proteger propósito, presupuesto y calidad, priorizando la retención y conversión docente sin comportarse de forma acusatoria.

## 5. Principios aprobados
Restringir el abuso, no el valor docente; limitar el costo, no la utilidad. El alcance incluye toda finalidad razonablemente vinculada al ecosistema escolar, permitiendo la programación o tareas técnicas siempre que tengan fin docente. Prevalece la privacidad de diseño y la no acusación.

## 6. Modelo de decisiones
Se establecieron las categorías: `allow`, `allow_bounded`, `clarify_local`, `deny_local`, `temporarily_throttled`, y `blocked_pending_review`.

## 7. Política por plan
- **Capa Gratuita:** Modelo eficiente (Rápido), 1 generación costosa simultánea, reservas de saldo con límites acotados, sin cobros sorpresa.
- **Plan Pagado:** Capacidad mayor, mayor contexto, prioridad de cola, protección frente a abusos de cuentas compartidas, y topes de Hard Cost Guard.
- **Institucional:** Bolsa compartida con límites y privacidad individual, reportes agregados y kill switches.

## 8. Threat model
Se identificaron 15 amenazas centrales (ej: token bombs, automatización masiva, manipulación de cliente, concurrencia maliciosa y financial exhaustion) con sus respectivos impactos y capas preventivas.

## 9. UX y reputación
Mensajes de rechazo o aclaración diseñados de manera formativa y amigable, evitando fórmulas o umbrales internos visibles.

## 10. Privacidad
Sin almacenamiento indefinido de prompts ni extracción de datos de estudiantes. Todo uso analítico será agregado y anonimizado.

## 11. Métricas
Control exhaustivo de falsos positivos, conversión afectada, abandono de uso y ahorro monetario producto de la idempotencia y prevención de abusos locales.

## 12. Shadow mode
Se fijó una implementación escalonada en cuatro fases: Shadow mode (sin afectar uso), Bloqueo inequívoco (ataques directos), Límites graduados (throttling/clarify) y Enforcement completo.

## 13. Qué NO se implementó
- No se redactó ni modificó código.
- No se activaron ni configuraron providers reales.
- No se crearon bases de datos ni migraciones de Supabase.
- No se activó la telemetría productiva.
- No se hizo deployment productivo.

## 14. Archivos modificados
- `docs/AULAGUARD_POLICY_AND_THREAT_MODEL.md` (Nuevo)
- `docs/PROMPT_18_34_AULAGUARD_POLICY_THREAT_MODEL_UX_REPORT.md` (Nuevo)
- `docs/CURRENT_PROJECT_STATUS.md` (Actualizado)

## 15. Validaciones
- `npx tsc --noEmit` -> OK
- `npm run lint` -> OK
- `npm run build` -> OK

## 16. Estado final
- **AulaGuard definido:** SÍ
- **Código modificado:** NO
- **Provider real ejecutado:** NO
- **API key usada:** NO
- **Supabase usado:** NO
- **Production tocada:** NO
- **allowedForProductIntegration:** false

## 17. Próximo paso
18.35 — AulaGuard Educational Scope Guard
