# PROMPT 18.45 — AulaGuard Passive Shadow Collection Report

**Estado:** COMPLETADO Y APROBADO  
**Hito:** PROMPT 18.45 — Recolección shadow pasiva y criterios de observabilidad en Preview  
**Fecha:** 2026-07-18  
**Rama:** `release/pilot-candidate-18-7`

---

## 1. Resumen Ejecutivo

El PROMPT 18.45 ha sido completado con éxito. Se activó en Vercel Preview la recopilación pasiva de evidencia operacional de AulaGuard para las operaciones IA que ya utilizan la integración protegida.

La recolección opera en modo exclusivamente observacional:

```
integration mode = observe_only
Educational Scope = shadow
Hard Cost = simulate
enforcement = false
activationAllowed = false
allowedForProductIntegration = false
```

La prueba sintética controlada produjo exactamente los resultados esperados:

```
3 eventos intentados
3 eventos persistidos
3 event IDs distintos
0 duplicados
0 campos faltantes
0 datos personales
0 contenido crudo
0 secretos
0 provider calls
0 credit mutations
0 operation result changes
3 filas eliminadas en cleanup
0 filas residuales
```

---

## 2. Cohorte de Operaciones Elegibles

Definida en `AULAGUARD_PASSIVE_SHADOW_COHORT` en `guarded-ai-operation.ts`:

| Operación | Módulo | Usa guarded operation | Tests | PII Risk | Elegible 18.45 |
|-----------|--------|----------------------|-------|----------|----------------|
| `monthly_planning_analyze` | Planificación Mensual | ✅ | ✅ | Ninguno | ✅ |
| `monthly_planning_generate_materials` | Planificación Mensual | ✅ | ✅ | Ninguno | ✅ |
| `test_prep_suggest_blueprint` | Preparación de Pruebas | ✅ | ✅ | Ninguno | ✅ |
| `test_prep_generate_document` | Preparación de Pruebas | ✅ | ✅ | Ninguno | ✅ |
| `report_generate` | Informes | ✅ | ✅ | Ninguno | ✅ |

### Criterios de inclusión

Solo son elegibles las operaciones que:
- Ya pasan por `guarded-ai-operation.ts`
- Tienen identificador estable
- Tienen tests de integración
- No requieren almacenar contenido
- Pueden producir evidencia únicamente técnica
- No alteran créditos mediante la observación
- No requieren cambios en UI
- No requieren cambios en providers

### Operaciones excluidas

Todas las operaciones que NO están en la cohorte explícita reciben automáticamente el `noopEvidenceSink`. En el hito 18.45 no se amplió la cobertura a módulos no completamente integrados.

---

## 3. Punto Central de Integración

**Archivo:** `src/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.ts`  
**Función:** `runGuardedAiOperation`

La colección pasiva se implementó en un único punto central. El mecanismo:

1. Determina si la operación pertenece a `AULAGUARD_PASSIVE_SHADOW_COHORT`
2. Si es elegible, resuelve el `deploymentStage` y el `requestFingerprint`
3. Llama a `resolveAulaGuardPilotSink()` para obtener el sink apropiado
4. Si no es elegible → `noopEvidenceSink`
5. Ejecuta la operación docente (sin cambiarla)
6. Registra un único evento terminal: `execution_completed` o `execution_failed`
7. Captura `failed_safe` sin propagar error al docente

**Semántica de persistencia:** `awaited` — la llamada al sink está awaited dentro del try/catch. El sink internamente usa `Promise.race([operation, timeout])` con un timeout de 3000ms en Preview para garantizar que no bloquea indefinidamente.

---

## 4. Contrato de Privacidad

### Campos permitidos

```
schema_version
event_id (técnico/sintético — SHA-256 fingerprint)
request_fingerprint (SHA-256 de requestId, primeros 16 chars)
occurred_at_minute_bucket (timestamp redondeado al minuto)
expires_at (fecha de expiración, 30 días)
phase (execution_completed / execution_failed)
operation_key
module_key
plan_tier
source
scope_proposed_decision (allow/deny — sin texto libre)
scope_effective_decision (allow/deny — sin texto libre)
hard_cost_decision
reason_groups (grupos técnicos de allowlist)
integration_warnings
input_size_bucket (empty/small/medium/large/extreme)
output_size_bucket (none/small/medium/large/bounded)
latency_bucket (under_250ms/250ms_to_1s/etc)
file_count_bucket (none/one/few/many)
result_class (success/application_error/unknown)
executor_calls_observed (int)
duplicate_execution_suspected (bool)
contains_raw_input = false (siempre)
contains_raw_output = false (siempre)
contains_student_data = false (siempre)
```

### Campos absolutamente prohibidos

```
prompt / userText
respuesta del modelo / output
contenido de documentos
objetivos de aprendizaje escritos
nombre del docente
nombre de estudiantes
correo electrónico
RUT
dirección / teléfono
nombre del colegio
texto de comunicaciones
texto de evaluaciones
respuestas de estudiantes
IDs de autenticación
tokens / headers / cookies
claves / service-role keys
URLs firmadas
stack traces sin sanitizar
```

### Garantías de implementación

- `containsRawInput: false` — hardcoded en el event builder
- `containsRawOutput: false` — hardcoded en el event builder
- `containsStudentData: false` — hardcoded en el event builder
- `userText` se usa únicamente para calcular `inputSizeBucket` (bucket de tamaño, sin almacenar el texto)
- El `requestFingerprint` es un SHA-256 parcial que no puede revertirse al `requestId` original
- `tenantFingerprint` es un SHA-256 del `tenantKey`, igualmente irreversible

---

## 5. Bug Corregido: expires_at overflow

**Descripción:** En `PrivateAulaGuardShadowEvidenceSink.mapToRecord()` existía un bug donde `occurredAtMinuteBucket` (ya en milisegundos Unix) se multiplicaba incorrectamente por `60 * 1000`, causando un desbordamiento numérico y produciendo una fecha inválida (`null` en base de datos).

**Corrección:** `c333d9ec9b445228348b6d94c4247aa9a6cfdf10`

```typescript
// ANTES (incorrecto):
const nowMs = event.occurredAtMinuteBucket * 60 * 1000;

// DESPUÉS (correcto):
// occurredAtMinuteBucket is already a Unix timestamp in ms (floor to minute)
const nowMs = event.occurredAtMinuteBucket;
```

---

## 6. Prueba Sintética Controlada

**Deployment:** `https://profeaplus-cgjpdrbpc-mavi-innovaitions-projects.vercel.app`  
**Invocación:** Una única invocación mediante `npx vercel curl` con token por hash SHA-256  
**Resultado:**

```json
{
  "previewRuntime": true,
  "expectedStaging": true,
  "observeOnly": true,
  "educationalScope": "shadow",
  "hardCost": "simulate",
  "enforcement": false,
  "eligibleOperations": 3,
  "operationAttempts": 3,
  "evidenceAttempted": 3,
  "evidencePersisted": 3,
  "distinctEventIds": 3,
  "duplicateEvents": 0,
  "missingRequiredFields": 0,
  "personalDataFields": 0,
  "rawContentFields": 0,
  "secretFields": 0,
  "providerCalls": 0,
  "creditMutations": 0,
  "operationResultChanges": 0,
  "cleanupDeletedRows": 3,
  "matchingRowsAfterCleanup": 0
}
```

---

## 7. Archivos Modificados

### Commit de código: `571a72698432acaaa3240ce29c02646a516b6c08`
```
feat: enable passive AulaGuard shadow collection in preview
M  src/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.ts
M  src/lib/ai-orchestration/aulaguard/integration/guarded-ai-operation.test.ts
```

### Commit de corrección de bug: `c333d9ec9b445228348b6d94c4247aa9a6cfdf10`
```
fix: correct expires_at overflow in private shadow evidence sink
M  src/lib/ai-orchestration/aulaguard/operational-evidence/private-persistent-sink.ts
```

---

## 8. Estado Final

```
PROMPT 18.45 COMPLETADO Y APROBADO
RECOLECCIÓN SHADOW PASIVA ACTIVA SOLO EN PREVIEW
OBSERVE_ONLY / SHADOW / SIMULATE
ENFORCEMENT DESACTIVADO
PRODUCTION INTACTA
```

### Invariantes mantenidas

- Production no fue modificada ni desplegada
- Sin `--prod`, sin promote, sin rollback, sin env pull
- Sin lectura de `.env`
- Sin push
- Sin migraciones
- Sin cambios de variables Vercel
- Sin provider calls
- Sin credit mutations
- Working tree limpio
- Endpoint temporal eliminado y no committeado
- Token eliminado

---

## 9. Próximo Hito

El próximo hito se definirá a partir de la evidencia operacional recogida pasivamente en Preview y del roadmap canónico del proyecto.

**No ejecutar en esta sesión.**

---

*Informe generado automáticamente al cierre del PROMPT 18.45.*
