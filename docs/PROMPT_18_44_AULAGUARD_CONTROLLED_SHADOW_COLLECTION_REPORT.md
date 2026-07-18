# PROMPT 18.44 — AulaGuard Controlled Shadow Persistence Probe

**Estado: COMPLETADO**  
**Fecha:** 2026-07-18  
**Rama:** `release/pilot-candidate-18-7`  
**HEAD de código:** `22cbff2c8fa90191e0aafa4439737be0ac3cc8de`

---

## Objetivo verificado

Demostrar que la arquitectura de shadow persistence de AulaGuard puede operar de forma reversible, segura y sin residuos en el entorno Preview de Vercel. Este documento refleja el Cierre Correctivo de la fase, habiendo alineado el store privado con el schema de base de datos de producción (`schema_version`, `expires_at`).

---

## Hechos demostrados

### Store real utilizado
- El endpoint temporal utilizó `createServiceClient()` del módulo `@/lib/supabase/service` con el proyecto de staging autorizado (`jbwbmd...tjcq`).
- Se validó `getAulaGuardServerConfig()` para confirmar que `effectiveEnabled = true` solo bajo el runtime Preview correcto.
- Se evaluó `evaluateAulaGuardRollout()` para confirmar el modo operativo antes de cualquier escritura.

### Ciclo de persistencia sintética
| Operación | Resultado |
|---|---|
| Escritura sintética | **1 fila insertada** |
| Verificación post-escritura | **1 fila encontrada** |
| Eliminación en `finally` | **1 fila eliminada** |
| Verificación post-limpieza | **0 filas residuales** |

### Seguridad de datos
| Métrica | Valor |
|---|---|
| Provider calls | 0 |
| Credit mutations | 0 |
| Personal data fields | 0 |
| Contains raw input | false |
| Contains raw output | false |
| Contains student data | false |

### Configuración operativa verificada
- `integrationMode`: `observe_only`
- `educationalScopeMode`: `shadow`
- `hardCostMode`: `simulate`
- `enforcementActive`: `false`
- `activationAllowed`: `false`
- `allowedForProductIntegration`: `false`
- `AULAGUARD_FORCE_OBSERVE_ONLY`: habilitado

### Staging confirmado
- Proyecto Supabase: `jbwbmd...tjcq`
- `VERCEL_ENV`: `preview`
- `AULAGUARD_PRIVATE_PERSISTENCE_ENABLED`: `true`
- `AULAGUARD_PRIVATE_SCHEMA_DEPLOYED`: `true`

---

## Infraestructura del probe

### Endpoint temporal
- Archivo: `src/app/api/internal/aulaguard-shadow-probe/route.ts`
- Característica: `server-only`, solo POST, verificación SHA-256 mediante `timingSafeEqual`
- Deployment: separado del deployment final
- Lifecycle: creado → deployment temporal → probe → eliminado → deployment final limpio

### Deployments
- Deployment temporal: `profeaplus-fd77inmyy-mavi-innovaitions-projects.vercel.app` (eliminado después del probe)
- Deployment final: `profeaplus-mue61v00g-mavi-innovaitions-projects.vercel.app` (sin ruta probe)

---

## Tabla: verificación Supabase post-probe

| Métrica | Resultado |
|---|---|
| Filas residuales propias | 0 |
| Total filas en tabla | 0 |
| RLS habilitado | true |
| Force RLS | true |
| Grants anon | 0 |
| Grants authenticated | 0 |
| Grants PUBLIC | 0 |
| Policies | 0 |
| Migraciones pendientes | 0 |

---

## Gates de calidad aprobados

| Gate | Estado |
|---|---|
| 12 test suites AulaGuard (línea base) | ✅ PASS |
| TypeScript (línea base) | ✅ PASS |
| Lint (línea base) | ✅ PASS |
| Build (línea base) | ✅ PASS |
| TypeScript (post-cleanup) | ✅ PASS |
| Lint (post-cleanup) | ✅ PASS |
| Build (post-cleanup, sin ruta probe) | ✅ PASS |
| 12 test suites AulaGuard (final) | ✅ PASS |
| Bundle cliente sin credenciales | ✅ PASS |
| Cero imports server-only desde client | ✅ PASS |

---

## Garantías de no-modificación

- **Production**: no modificada, no afectada
- **Staging anterior**: no modificado
- **APIs**: no modificadas
- **Variables Vercel**: no modificadas
- **Claves**: no rotadas (decisión explícita del propietario)
- **Módulos productivos**: ninguno modificado en esta ejecución (todos restaurados desde HEAD antes de iniciar)

---

## Decisión de seguridad aceptada

El propietario del proyecto aceptó explícitamente el riesgo residual de las credenciales del staging temporal previo. Esta decisión no implica ninguna acción de rotación en el contexto del PROMPT 18.44.

---

## Próximo paso

**PROMPT 18.45 — Recolección shadow pasiva y criterios de observabilidad en Preview**

El ciclo write/verify/delete del probe confirma que la arquitectura de AulaGuard está lista para iniciar la recolección pasiva de eventos operativos en el entorno Preview, sujeto a la política de sampling y al flag `AULAGUARD_FORCE_OBSERVE_ONLY`.

> No comenzar 18.45 en esta sesión.
