# PROMPT 18.36 — AulaGuard Hard Cost Guard

## 1. Objetivo
Implementar el núcleo provider-agnostic y server-owned de AulaGuard Hard Cost Guard para proteger los recursos y presupuestos, asegurando que ninguna solicitud, usuario o institución pueda generar un consumo ilimitado. 

## 2. Estado base
El sistema partió desde un estado estable tras la implementación del Educational Scope Guard, sin políticas económicas previas integradas en el pipeline de IA y sin protección contra consumos excesivos más allá de los topes heredados.

## 3. Inventario revisado
Se revisaron las políticas de planes (FREE_TRIAL_CREDITS = 100), los operation keys existentes y los tipos de planes (`free_trial`, `paid`, `institutional`, `institutional_strict`, `admin`). No se alteraron estos valores.

## 4. Arquitectura implementada
Se construyó un motor puro que evalúa políticas deterministas antes de generar cualquier llamada a un provider. Todo corre bajo un modelo sin estado lateral, con resultados explícitos.

## 5. Política server-owned
El guard requiere obligatoriamente una política (`AulaGuardOperationCostPolicy`) controlada por el servidor, rechazando cualquier parámetro de costos proveniente del cliente.

## 6. Preflight económico
Se evalúa si la solicitud es válida, si cumple límites de caracteres/tokens/archivos/páginas/imágenes y si su costo entra en los umbrales diarios y mensuales antes de autorizar el flujo.

## 7. Reserva e idempotencia
Se definieron contratos robustos (`AulaGuardHardCostStore`) que manejan reservas atómicas (`reserveAtomic`, `settleAtomic`, `releaseAtomic`) vinculadas a `idempotencyKey` para evitar cobros dobles en requests concurrentes o reintentos.

## 8. Concurrencia
La política controla operaciones concurrentes mediante un límite claro. Una misma operación en proceso no permitirá iniciar otra si supera el `maximumConcurrentOperations`.

## 9. Rate limits
Se añadieron controles de ventanas:
- ráfaga (burst)
- por hora
- diario
- mensual

## 10. Presupuestos user/tenant/global
El control considera tanto el límite propio del usuario, como el tope presupuestario para la institución (tenant) y una barrera global de la plataforma, denegando excesos sin excepción.

## 11. Circuit breaker y kill switch
Un `providerCircuitOpen` rechazará solicitudes si el provider está degradado, y `killSwitchActive` suspende toda la generación en situaciones de emergencia.

## 12. Settlement y devoluciones
Las reglas aseguran que, ante errores internos, timeout, fallos de proveedor o cancelaciones, no se cobre al usuario (0 cobro, liberación total). Si hay `estimator_drift_detected`, Profe A+ asume la diferencia y el usuario solo paga la reserva.

## 13. Política por plan
La lógica discrimina por `planTier` delegando a las políticas server-owned la definición de capacidades superiores para planes `paid` o presupuestos institucionales, manteniendo la gratuidad ajustada y segura.

## 14. Corpus
Se crearon más de 48 casos (en `corpus.ts`) probando cada variante (validos, bounded, reservas, limites de budget/burst/hourly, fallos técnicos, duplicación). 

## 15. Invariantes económicas
Tests demuestran:
- 0 cobro ante timeout/errores
- `settledUnits + releasedUnits = reservedUnits` (al liquidar con éxito)
- No hay consumos que creen saldos negativos.

## 16. Seguridad y privacidad
No hay filtración de prompts, API keys ni secretos.
No se ejecutan providers reales ni peticiones de red.
No se usan `.env` ni se conectó a BD productiva.

## 17. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/aulaguard/hard-cost/types.ts` | Creado: interfaces y tipos del motor de costos |
| `src/lib/ai-orchestration/aulaguard/hard-cost/policy.ts` | Creado: modelo de política server-owned |
| `src/lib/ai-orchestration/aulaguard/hard-cost/store.ts` | Creado: contrato del store atómico |
| `src/lib/ai-orchestration/aulaguard/hard-cost/in-memory-store.ts` | Creado: store de test |
| `src/lib/ai-orchestration/aulaguard/hard-cost/settlement.ts` | Creado: lógica de liquidación segura |
| `src/lib/ai-orchestration/aulaguard/hard-cost/hard-cost-guard.ts` | Creado: núcleo preflight |
| `src/lib/ai-orchestration/aulaguard/hard-cost/corpus.ts` | Creado: casos base y edge |
| `src/lib/ai-orchestration/aulaguard/hard-cost/hard-cost-guard.test.ts` | Creado: suite de 54+ tests funcionales |
| `src/lib/ai-orchestration/aulaguard/hard-cost/index.ts` | Creado: barrel module |
| `src/lib/ai-orchestration/aulaguard/index.ts` | Actualizado: export public API |
| `docs/PROMPT_18_36_AULAGUARD_HARD_COST_GUARD_REPORT.md` | Creado |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado |

## 18. Validaciones
| Comando | Resultado |
|---|---|
| hard-cost-guard.test.ts | PASSED |
| educational-scope-guard.test.ts | PASSED |
| gemini-real-adapter.test.ts | PASSED |
| gemini-manual-smoke.test.ts | PASSED |
| provider-readiness-checklist.test.ts | PASSED |
| provider-execution-log.test.ts | PASSED |
| npx tsc --noEmit | PASSED |
| npm run lint | PASSED |
| npm run build | PASSED |

## 19. Qué NO se integró
No hay endpoints productivos, server actions ni base de datos Supabase modificada. No hay cobros MercadoPago ni vistas en el dashboard administrativo.

## 20. Estado final
AulaGuard Hard Cost Guard implementado: SÍ
Modo predeterminado: simulate
Enforcement productivo activo: NO
Store productivo implementado: NO
Store en memoria test-only: SÍ
Provider utilizado: NINGUNO
Provider calls: 0
Network calls: 0
Supabase usado: NO
DB writes: NO
ai_gateway_metrics: NO
allowedForProductIntegration: false

## 21. Próximo paso
18.37 — AulaGuard integración transversal y planes
