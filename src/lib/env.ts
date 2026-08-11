/**
 * Canonical typed environment contract for Profe A+.
 *
 * R02: ONE authoritative typed environment contract.
 * - Distinguishes local / test / preview / staging / production.
 * - Defines required, optional, and forbidden variable combinations.
 * - Enforces Production safety constraints.
 * - Never reads real secret values; only asserts their presence.
 * - Safe to import server-only (use via Server Actions / API routes only).
 *
 * DO NOT import from client components.
 * DO NOT print secret values.
 */

export type ProfeaEnvironment =
  | "local"
  | "test"
  | "preview"
  | "staging"
  | "production";

export type ProfeaEnvValidationResult =
  | { ok: true; env: ProfeaEnvironment }
  | { ok: false; env: ProfeaEnvironment; errors: string[] };

/**
 * Detect the current environment from synthetic env map (for testing)
 * or from real process.env (for runtime).
 */
export function detectEnvironment(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): ProfeaEnvironment {
  const nodeEnv = envMap.NODE_ENV ?? "";
  const vercelEnv = envMap.VERCEL_ENV ?? "";

  if (nodeEnv === "test") return "test";
  if (nodeEnv === "development") return "local";
  if (vercelEnv === "preview") return "preview";
  if (vercelEnv === "production") return "production";
  // staging: VERCEL_ENV=development or explicit PROFE_ENV=staging on Vercel
  if (envMap.PROFE_ENV === "staging") return "staging";
  // fallback for non-Vercel staging pipelines
  if (vercelEnv === "development" && nodeEnv === "production") return "staging";
  return "local";
}

/** Required variable keys by environment tier. */
const REQUIRED_KEYS: Record<ProfeaEnvironment, string[]> = {
  local: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
  test: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
  preview: [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "GEMINI_API_KEY",
  ],
  staging: [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "GEMINI_API_KEY",
  ],
  production: [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "GEMINI_API_KEY",
    "NEXTAUTH_SECRET",
  ],
};

/**
 * URL variables that must parse as valid URLs when present.
 */
const URL_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SITE_URL",
];

function isValidUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate the environment against the canonical contract.
 * Accepts an optional synthetic env map for testing (no real secrets).
 *
 * Returns { ok: true } or { ok: false, errors: string[] }.
 * Does NOT throw; callers decide whether to abort.
 */
export function validateEnvironment(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): ProfeaEnvValidationResult {
  const env = detectEnvironment(envMap);
  const errors: string[] = [];

  // 1. Required keys must be present (non-empty)
  for (const key of REQUIRED_KEYS[env]) {
    if (!envMap[key]) {
      errors.push(`Missing required env var: ${key} (env=${env})`);
    }
  }

  // 2. URL variables must be valid URLs when present
  for (const key of URL_KEYS) {
    const val = envMap[key];
    if (val && !isValidUrl(val)) {
      errors.push(`Invalid URL for ${key}: must be a valid URL`);
    }
  }

  // 3. Production safety: unsafe development flags must not be set
  if (env === "production") {
    if (envMap.NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT === "true") {
      errors.push(
        "PRODUCTION_SAFETY_VIOLATION: NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT must not be true in production"
      );
    }
    if (envMap.PROFE_ALLOW_LEGACY_CREDITS === "true") {
      errors.push(
        "PRODUCTION_SAFETY_VIOLATION: PROFE_ALLOW_LEGACY_CREDITS must not be true (legacy credits are non-reactivatable)"
      );
    }
    if (envMap.NODE_ENV !== "production") {
      errors.push(
        "PRODUCTION_SAFETY_VIOLATION: NODE_ENV must be 'production' in production"
      );
    }
  }

  // 4. Legacy credits cannot be reactivated by any env flag
  if (envMap.PROFE_ALLOW_LEGACY_CREDITS === "true") {
    errors.push(
      "INVARIANT_VIOLATION: Legacy credits are non-reactivatable; PROFE_ALLOW_LEGACY_CREDITS=true is forbidden"
    );
  }

  // 5. Service-role key must NEVER be exposed in a NEXT_PUBLIC_ var
  for (const key of Object.keys(envMap)) {
    if (
      key.startsWith("NEXT_PUBLIC_") &&
      (key.toLowerCase().includes("service_role") ||
        key.toLowerCase().includes("service-role"))
    ) {
      errors.push(
        `SECURITY_VIOLATION: service-role credential must not be in a public env var: ${key}`
      );
    }
  }

  // 6. MercadoPago: staging mode allowed only in local/preview/staging
  if (
    envMap.NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT === "true" &&
    env === "production"
  ) {
    errors.push(
      "MERCADOPAGO_VIOLATION: MP staging checkout must not be enabled in production"
    );
  }

  if (errors.length > 0) {
    return { ok: false, env, errors };
  }
  return { ok: true, env };
}

/**
 * Fail-fast: call this at application startup in server contexts.
 * Throws immediately if critical environment configuration is invalid.
 *
 * Only reads presence/format of vars, never prints values.
 */
export function assertEnvironmentValid(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): void {
  const result = validateEnvironment(envMap);
  if (!result.ok) {
    // Surface only the error messages, never variable values
    throw new Error(
      `PROFE_ENV_INVALID: Critical environment misconfiguration detected (env=${result.env}):\n` +
        result.errors.join("\n")
    );
  }
}
