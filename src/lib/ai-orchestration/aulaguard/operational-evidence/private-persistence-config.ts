
export type AulaGuardPrivatePersistenceConfig = Readonly<{
  previewRuntime: boolean;
  persistenceRequested: boolean;
  schemaDeployed: boolean;
  forceObserveOnly: true;
  supabaseUrlPresent: boolean;
  serverCredentialPresent: boolean;
  effectiveEnabled: boolean;
  disabledReason:
    | null
    | "not_preview"
    | "persistence_not_requested"
    | "schema_not_deployed"
    | "missing_supabase_url"
    | "missing_server_credential"
    | "invalid_configuration";
}>;

function parseBooleanEnvStrict(val: string | undefined, defaultValue: boolean): boolean | "invalid" {
  if (val === undefined || val === null || val.trim() === "") return defaultValue;
  const t = val.trim().toLowerCase();
  if (t === "true") return true;
  if (t === "false") return false;
  return "invalid";
}

export function getAulaGuardServerConfig(): AulaGuardPrivatePersistenceConfig {
  const vercelEnv = process.env.VERCEL_ENV?.trim().toLowerCase();
  const previewRuntime = vercelEnv === "preview";
  
  const reqEnv = parseBooleanEnvStrict(process.env.AULAGUARD_PRIVATE_PERSISTENCE_ENABLED, false);
  const schEnv = parseBooleanEnvStrict(process.env.AULAGUARD_PRIVATE_SCHEMA_DEPLOYED, false);
  const forceEnv = parseBooleanEnvStrict(process.env.AULAGUARD_FORCE_OBSERVE_ONLY, true);

  const persistenceRequested = reqEnv === true;
  const schemaDeployed = schEnv === true;
  const forceObserveOnly = true as const;

  const hasInvalidConfig = reqEnv === "invalid" || schEnv === "invalid" || forceEnv === "invalid" || forceEnv === false;
  
  const supabaseUrlPresent = !!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serverCredentialPresent = !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  let effectiveEnabled = true;
  let disabledReason: AulaGuardPrivatePersistenceConfig["disabledReason"] = null;

  if (hasInvalidConfig) {
    effectiveEnabled = false;
    disabledReason = "invalid_configuration";
  } else if (!persistenceRequested) {
    effectiveEnabled = false;
    disabledReason = "persistence_not_requested";
  } else if (!previewRuntime) {
    effectiveEnabled = false;
    disabledReason = "not_preview";
  } else if (!schemaDeployed) {
    effectiveEnabled = false;
    disabledReason = "schema_not_deployed";
  } else if (!supabaseUrlPresent) {
    effectiveEnabled = false;
    disabledReason = "missing_supabase_url";
  } else if (!serverCredentialPresent) {
    effectiveEnabled = false;
    disabledReason = "missing_server_credential";
  }

  return {
    previewRuntime,
    persistenceRequested,
    schemaDeployed,
    forceObserveOnly,
    supabaseUrlPresent,
    serverCredentialPresent,
    effectiveEnabled,
    disabledReason
  };
}
