import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardOperationalEvent } from "./types";

/**
 * ExistingMetricsAulaGuardEvidenceSink
 * 
 * Target helper: ai-metrics-persistence.ts
 * Status: INCOMPATIBLE (Caso C)
 * Reason: El helper canónico existente requiere "user_id" crudo (UUID format), el cual no 
 *         puede ser proveído por AulaGuard de forma segura sin romper la regla de privacidad
 *         y minimización (no almacenar IDs crudos ni contenido). Además, requiere pasar 
 *         por la política RLS que compara user_id con auth.uid(), lo cual bloquea writes
 *         anonimizados o de sistema. El helper tampoco soporta el payload minimizado 
 *         sin modificaciones mayores.
 */
export class ExistingMetricsAulaGuardEvidenceSink implements AulaGuardEvidenceSink {
  readonly sinkName = "ExistingMetricsAulaGuardEvidenceSink";

  async record(_event: AulaGuardOperationalEvent): Promise<"recorded" | "failed_safe" | "noop"> {
    // Caso C: Helper inseguro o incompatible.
    // Retornamos failed_safe para desactivar la escritura sin alterar el flujo original.
    // En producción/preview esto causará que el sink no guarde eventos,
    // garantizando que no se improvisen tablas ni migraciones inseguras.
    return "failed_safe";
  }
}
