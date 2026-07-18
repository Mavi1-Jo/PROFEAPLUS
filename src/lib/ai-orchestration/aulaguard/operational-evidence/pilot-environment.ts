export type AulaGuardServerDeploymentStage =
  | "preview"
  | "qa_internal"
  | "production"
  | "development"
  | "test"
  | "unknown";

type EnvironmentSource = Readonly<{
  vercelEnv?: string;
  qaInternal?: boolean;
}>;

export function resolveAulaGuardServerDeploymentStage(
  source: EnvironmentSource = {
    vercelEnv: process.env.VERCEL_ENV,
    qaInternal: false, // No existe señal canónica actual para qa_internal, se deja fail-closed
  }
): AulaGuardServerDeploymentStage {
  if (source.vercelEnv === "production") {
    return "production";
  }

  if (source.vercelEnv === "preview") {
    return "preview";
  }

  if (source.qaInternal === true) {
    return "qa_internal";
  }

  return "unknown";
}
