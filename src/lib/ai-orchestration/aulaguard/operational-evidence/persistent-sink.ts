import type { AulaGuardEvidenceSink } from "./sink";
import type { AulaGuardOperationalEvent } from "./types";

/**
 * ExistingMetricsAulaGuardEvidenceSink
 * 
 * Status: Adapter diseñado pero no habilitado por incompatibilidad contractual.
 * Reason: El helper canónico existente requiere "user_id" crudo (UUID format), el cual no 
 *         puede ser proveído por AulaGuard de forma segura sin romper la regla de privacidad
 *         y minimización. Además, requiere pasar por la política RLS que compara user_id 
 *         con auth.uid(). 
 */
export class ExistingMetricsAulaGuardEvidenceSink implements AulaGuardEvidenceSink {
  readonly sinkName = "ExistingMetricsAulaGuardEvidenceSink";

  async record(_event: AulaGuardOperationalEvent): Promise<"recorded" | "failed_safe" | "noop"> {
    // Implementación de timeout validado mediante Promise.race para asegurar que 
    // nunca bloqueamos el executor si el sink subyacente falla o queda colgado.
    // Retornamos failed_safe para desactivar la escritura por incompatibilidad (Caso C).
    const operation = new Promise<"failed_safe">(resolve => {
      // Simular que el adapter interno siempre falla de forma segura
      setTimeout(() => resolve("failed_safe"), 10);
    });

    const timeout = new Promise<"failed_safe">(resolve => {
      setTimeout(() => resolve("failed_safe"), 100);
    });

    return Promise.race([operation, timeout]);
  }
}
