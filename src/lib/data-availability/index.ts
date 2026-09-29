/**
 * PROFE A+ — Data Availability Contract
 * Per R4 §10-§18 (P2-07 DB failures collapsed into [] / 0 / false remediation).
 *
 * Distinguishes:
 * - COMPLETE: all required source queries succeeded. (Empty records are COMPLETE with count=0).
 * - PARTIAL: some sources succeeded, but non-critical/optional queries failed.
 * - UNAVAILABLE: required source query failed or data cannot be trusted.
 */

export type DataAvailabilityStatus = "COMPLETE" | "PARTIAL" | "UNAVAILABLE";

export interface DataAvailabilityResult<T> {
  status: DataAvailabilityStatus;
  data: T;
  unavailableSources: string[];
  warning?: string;
  partialWarning?: string;
}

export function evaluateDataAvailability<T>(input: {
  data: T;
  requiredFailed?: string[];
  optionalFailed?: string[];
  sources?: Array<{ name: string; querySucceeded: boolean; isCritical?: boolean }>;
}): DataAvailabilityResult<T> {
  const req = input.requiredFailed ? [...input.requiredFailed] : [];
  const opt = input.optionalFailed ? [...input.optionalFailed] : [];

  if (input.sources) {
    for (const s of input.sources) {
      if (!s.querySucceeded) {
        if (s.isCritical) {
          if (!req.includes(s.name)) req.push(s.name);
        } else {
          if (!opt.includes(s.name)) opt.push(s.name);
        }
      }
    }
  }

  if (req.length > 0) {
    const warning = `Fuentes de datos requeridas no disponibles: ${req.join(", ")}.`;
    return {
      status: "UNAVAILABLE",
      data: input.data,
      unavailableSources: [...req, ...opt],
      warning,
      partialWarning: warning,
    };
  }

  if (opt.length > 0) {
    const warning = `Algunas fuentes de datos no estuvieron disponibles (${opt.join(", ")}). No inferir ausencia a partir de datos no disponibles.`;
    return {
      status: "PARTIAL",
      data: input.data,
      unavailableSources: opt,
      warning,
      partialWarning: warning,
    };
  }

  return {
    status: "COMPLETE",
    data: input.data,
    unavailableSources: [],
  };
}
