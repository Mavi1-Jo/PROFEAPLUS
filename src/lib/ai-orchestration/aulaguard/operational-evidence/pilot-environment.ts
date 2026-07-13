export type AulaGuardServerDeploymentStage =
  | "preview"
  | "qa_internal"
  | "production"
  | "development"
  | "test"
  | "unknown";

export function resolveAulaGuardServerDeploymentStage(): AulaGuardServerDeploymentStage {
  // Blocked: there is no secure server-owned helper to resolve VERCEL_ENV exposed 
  // safely for use in lib. Thus, we return "unknown" to fail-safe and prevent
  // writing to the wrong persistent sink.
  return "unknown";
}
