# AulaGuard Shadow Observability Criteria

**Versión:** 1.1  
**Hito:** PROMPT 18.46  
**Estado:** DEFINIDO Y AGREGADOR IMPLEMENTADO — pendiente de validación con datos reales  
**Fecha:** 2026-07-18

---

## 1. Propósito

Este documento define los criterios tipados y contractuales para medir la calidad, cobertura, confiabilidad, impacto y privacidad de la recolección shadow pasiva de AulaGuard en Vercel Preview.

Estos criterios **no activan enforcement**. Son la base para decidir pasos posteriores una vez que se acumule evidencia real.

---

## 2. Criterios de Cobertura

| Métrica | Descripción | Umbral Mínimo (decisión futura) |
|---------|-------------|--------------------------------|
| `eligible_operation_attempts` | Total de intentos de operaciones en la cohorte elegible | ≥ 20 |
| `evidence_events_attempted` | Total de eventos de evidencia que el sink intentó registrar | = `eligible_operation_attempts` |
| `evidence_events_persisted` | Total de eventos confirmados en Supabase | ≥ 95% de attempts |
| `collection_coverage_rate` | `persisted / attempted` | ≥ 0.95 |

---

## 3. Criterios de Calidad

| Métrica | Descripción | Valor Aceptable |
|---------|-------------|-----------------|
| `missing_required_field_rate` | Tasa de eventos con campos requeridos ausentes | 0% |
| `invalid_reason_code_rate` | Tasa de reason_groups fuera de allowlist | 0% |
| `duplicate_event_rate` | Tasa de event_id duplicados | 0% |
| `unknown_operation_rate` | Tasa de operation_key no reconocidas | 0% |

### Campos requeridos (non-nullable)

```
schema_version
event_id
phase
occurred_at_minute_bucket
expires_at
operation_key
source
scope_proposed_decision
scope_effective_decision
result_class
executor_calls_observed
```

### Reason groups de allowlist

```
educational
ambiguous
off_domain
injection
client_manipulation
file_untrusted
cost_limit
concurrency
budget
missing_context
internal
```

---

## 4. Criterios de Confiabilidad

| Métrica | Descripción | Valor Aceptable |
|---------|-------------|-----------------|
| `sink_success_rate` | Tasa de retornos `recorded` del sink | ≥ 0.95 |
| `sink_failed_safe_rate` | Tasa de retornos `failed_safe` del sink | ≤ 0.05 |
| `persistence_timeout_rate` | Tasa de eventos que excedieron el timeout del sink | ≤ 0.05 |

### Configuración de timeout

```
Production = no ejecuta (observe_only, no eligible)
Preview = 3000ms (bounded best-effort)
Semántica = awaited con Promise.race([operation, timeout])
```

---

## 5. Criterios de Impacto

| Métrica | Descripción | Valor Aceptable |
|---------|-------------|-----------------|
| `provider_call_delta` | Diferencia en llamadas a proveedor vs operación sin evidencia | 0 |
| `credit_mutation_delta` | Diferencia en créditos consumidos vs operación sin evidencia | 0 |
| `operation_result_delta` | Diferencia en resultado docente vs operación sin evidencia | 0 |
| `latency_overhead_ms` | Overhead introducido por la capa de evidencia | Documentar, no bloquear |

### Garantías de no-impacto

- La colección no modifica el resultado devuelto por `execute()`
- El sink se invoca después de que `execute()` completó
- Un fallo del sink (`failed_safe`) no lanza excepción al docente
- Un timeout del sink no lanza excepción al docente
- No se crean llamadas a providers adicionales
- No se modifican reservaciones de créditos

---

## 6. Criterios de Privacidad

| Métrica | Descripción | Valor Aceptable |
|---------|-------------|-----------------|
| `personal_data_fields_detected` | Campos con nombres de personas, correos, RUT | 0 |
| `raw_content_fields_detected` | Campos con prompt, respuesta, contenido libre | 0 |
| `secret_fields_detected` | Campos con tokens, claves, credenciales | 0 |

### Campos señuelo de prueba

Los tests de privacidad deben incluir objetos con los siguientes campos y verificar que ninguno llegue al payload persistido:

```
teacherName
studentName
email
rut
prompt
response
documentContent
authorization
cookie
serviceRoleKey
x-api-key
supabase_url
connection_string
```

---

## 7. Criterios de la Prueba Sintética Controlada

Todos deben cumplirse exactamente para aprobar el hito:

| Criterio | Valor Esperado | Resultado 18.45 |
|----------|---------------|-----------------|
| `coverage` | 100% | ✅ 100% |
| `evidence_events_persisted` | 3 | ✅ 3 |
| `distinct_event_ids` | 3 | ✅ 3 |
| `duplicate_rate` | 0% | ✅ 0% |
| `missing_required_fields` | 0 | ✅ 0 |
| `personal_data_fields` | 0 | ✅ 0 |
| `raw_content_fields` | 0 | ✅ 0 |
| `secret_fields` | 0 | ✅ 0 |
| `provider_call_delta` | 0 | ✅ 0 |
| `credit_mutation_delta` | 0 | ✅ 0 |
| `operation_result_delta` | 0 | ✅ 0 |
| `sink_success_rate` | 100% | ✅ 100% |
| `cleanup_rate` | 100% | ✅ 100% |
| `residual_rows` | 0 | ✅ 0 |

---

## 8. Umbrales para Observación Futura en Preview

Estos umbrales **no son para enforcement**. Son los mínimos requeridos antes de tomar cualquier decisión de activación posterior:

| Criterio | Mínimo |
|----------|--------|
| Eventos antes de decisión posterior | ≥ 20 |
| Operaciones distintas observadas | ≥ 3 |
| `duplicate_rate` aceptable | 0% |
| `personal_data_fields` aceptable | 0 |
| `secret_fields` aceptable | 0 |
| `operation_result_delta` aceptable | 0 |
| `provider_call_delta` aceptable | 0 |
| `credit_mutation_delta` aceptable | 0 |

---

## 9. Restricciones de Activación

La recolección **sólo se activa** si:

1. `VERCEL_ENV === "preview"` — never en Production
2. `AULAGUARD_PRIVATE_PERSISTENCE_ENABLED === "true"` — gateado por variable de entorno
3. `AULAGUARD_PRIVATE_SCHEMA_DEPLOYED === "true"` — schema verificado
4. `AULAGUARD_FORCE_OBSERVE_ONLY === "true"` — modo observe_only forzado
5. La operación pertenece a `AULAGUARD_PASSIVE_SHADOW_COHORT`
6. El request pasa el sampling (`samplePermille` del pilot policy)

Si **cualquiera** de estas condiciones no se cumple → `noopEvidenceSink`.

---

## 10. Siguiente Hito

El próximo hito se definirá a partir de:

1. La evidencia operacional acumulada pasivamente en Preview
2. El análisis de los criterios de calidad y confiabilidad
3. El roadmap canónico de AulaGuard

**No ejecutar el próximo hito sin revisión de estos datos.**

## 11. Criterios de Agregación (PROMPT 18.46)

La agregación de observabilidad se rige por un **Gate Técnico**:
- **Eventos insuficientes**: falla si < 20 (sintéticos).
- **Operaciones insuficientes**: falla si < 3 (sintéticos).
- **Duplicados**: falla si > 0.
- **Campos faltantes**: falla si > 0.
- **PII / Raw / Secretos**: falla si > 0.
- **enforcementAllowed**: Siempre bloqueado en `false`.

---

*Documento actualizado al cierre del PROMPT 18.46.*
