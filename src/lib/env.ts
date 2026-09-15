/**
 * Canonical typed environment contract for Profe A+.
 *
 * R02 / Phase 3 Hardened: ONE authoritative typed environment contract.
 * - Distinguishes local / test / preview / staging / production.
 * - Defines required, optional, and forbidden variable combinations.
 * - Feature-gated validation for DATABASE_URL, CRON_SECRET, MercadoPago, AI Gateway.
 * - Enforces canonical application origin resolution (APP_URL / NEXT_PUBLIC_SITE_URL).
 * - Enforces Production safety constraints.
 * - Never reads or prints real secret values; only asserts presence/format.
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

/** Core production keys mandatory for general runtime */
export const CORE_PRODUCTION_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

/** Required variable keys by environment tier. (Note: NEXTAUTH_SECRET removed per audit finding P1-03) */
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
  ],
};

/**
 * URL variables that must parse as valid URLs when present.
 */
const URL_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SITE_URL",
  "APP_URL",
];

export const CANONICAL_ORIGIN_ENV_KEYS = [
  "APP_URL",
  "NEXT_PUBLIC_SITE_URL",
  "NEXT_PUBLIC_APP_URL",
] as const;

function isValidUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalize an origin URL: parses, lowercases protocol and host, trims path/trailing slashes.
 */
export function normalizeOriginString(raw: string): string {
  const trimmed = raw.trim();
  const parsed = new URL(trimmed);
  return `${parsed.protocol}//${parsed.host}`;
}

/**
 * Canonical application origin resolver.
 * Enforces:
 * - Reads only configured env variables (APP_URL, NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_APP_URL).
 * - Zero authority to incoming Host or x-forwarded-proto headers.
 * - In production/staging, requires valid HTTPS origin (fails closed if missing or HTTP).
 * - Fails closed if APP_URL and NEXT_PUBLIC_SITE_URL both exist and conflict.
 * - In test/local, falls back to http://localhost:3000 if not configured.
 */
export function resolveCanonicalAppOrigin(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): string {
  const env = detectEnvironment(envMap);
  const appUrl = envMap.APP_URL?.trim();
  const siteUrl = envMap.NEXT_PUBLIC_SITE_URL?.trim();
  const publicAppUrl = envMap.NEXT_PUBLIC_APP_URL?.trim();

  // 1. Conflict detection between APP_URL and NEXT_PUBLIC_SITE_URL
  if (appUrl && siteUrl) {
    if (!isValidUrl(appUrl) || !isValidUrl(siteUrl)) {
      throw new Error(
        "CANONICAL_ORIGIN_INVALID: Configured app origin must be a syntactically valid URL"
      );
    }
    const normApp = normalizeOriginString(appUrl);
    const normSite = normalizeOriginString(siteUrl);
    if (normApp !== normSite) {
      throw new Error(
        "CANONICAL_ORIGIN_CONFLICT: APP_URL and NEXT_PUBLIC_SITE_URL resolve to conflicting origins"
      );
    }
  }

  const candidate = appUrl || siteUrl || publicAppUrl;

  // 2. Local / test fallback
  if (!candidate) {
    if (env === "local" || env === "test") {
      return "http://localhost:3000";
    }
    throw new Error(
      `CANONICAL_ORIGIN_MISSING: Configured application origin (APP_URL or NEXT_PUBLIC_SITE_URL) is mandatory in ${env}`
    );
  }

  // 3. Syntax validation
  if (!isValidUrl(candidate)) {
    throw new Error(
      "CANONICAL_ORIGIN_INVALID: Configured application origin must be a syntactically valid URL"
    );
  }

  const parsed = new URL(candidate);

  if (parsed.username || parsed.password) {
    throw new Error(
      "CANONICAL_ORIGIN_INVALID: Application origin must not contain credentials"
    );
  }

  // 4. Insecure protocol check in production / staging / preview
  if (env === "production" || env === "staging" || env === "preview") {
    if (parsed.protocol !== "https:") {
      throw new Error(
        `CANONICAL_ORIGIN_INSECURE: Production and staging application origin must use HTTPS (received: ${parsed.protocol})`
      );
    }
  }

  return `${parsed.protocol}//${parsed.host}`;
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

  // 3. Canonical origin conflict check if both APP_URL and NEXT_PUBLIC_SITE_URL present
  if (envMap.APP_URL && envMap.NEXT_PUBLIC_SITE_URL) {
    if (isValidUrl(envMap.APP_URL) && isValidUrl(envMap.NEXT_PUBLIC_SITE_URL)) {
      const normApp = normalizeOriginString(envMap.APP_URL);
      const normSite = normalizeOriginString(envMap.NEXT_PUBLIC_SITE_URL);
      if (normApp !== normSite) {
        errors.push(
          "CANONICAL_ORIGIN_CONFLICT: APP_URL and NEXT_PUBLIC_SITE_URL resolve to conflicting origins"
        );
      }
    }
  }

  // 4. Production application origin must be HTTPS when present
  if (env === "production") {
    const candidate =
      envMap.APP_URL || envMap.NEXT_PUBLIC_SITE_URL || envMap.NEXT_PUBLIC_APP_URL;
    if (candidate && isValidUrl(candidate)) {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "https:") {
        errors.push(
          "PRODUCTION_SAFETY_VIOLATION: Production application origin must use HTTPS"
        );
      }
    }
  }

  // 5. DATABASE_URL: feature-gated; if present, must be valid postgres URL
  if (envMap.DATABASE_URL) {
    const dbUrl = envMap.DATABASE_URL.trim();
    if (!isValidUrl(dbUrl)) {
      errors.push("Invalid URL for DATABASE_URL: must be a valid connection URL");
    } else {
      const parsed = new URL(dbUrl);
      if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
        errors.push(
          "DATABASE_URL_PROTOCOL_VIOLATION: DATABASE_URL must use postgres: or postgresql: protocol"
        );
      }
      if (!parsed.hostname) {
        errors.push(
          "DATABASE_URL_HOSTNAME_VIOLATION: DATABASE_URL must specify a valid database hostname"
        );
      }
    }
  }

  // 6. Production safety: unsafe development flags must not be set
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

  // 7. Legacy credits cannot be reactivated by any env flag
  if (envMap.PROFE_ALLOW_LEGACY_CREDITS === "true") {
    errors.push(
      "INVARIANT_VIOLATION: Legacy credits are non-reactivatable; PROFE_ALLOW_LEGACY_CREDITS=true is forbidden"
    );
  }

  // 8. Service-role key must NEVER be exposed in a NEXT_PUBLIC_ var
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

  // 9. MercadoPago: staging mode allowed only in local/preview/staging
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

/**
 * Call-site assertion for DATABASE_URL (LangGraph checkpointer feature boundary).
 * Fails fast if DATABASE_URL is missing or malformed when PostgresSaver is explicitly requested.
 */
export function assertDatabaseUrlValid(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): void {
  const raw = envMap.DATABASE_URL?.trim();
  if (!raw) {
    throw new Error("DATABASE_URL_REQUIRED: DATABASE_URL is required for Postgres checkpointer feature");
  }
  if (!isValidUrl(raw)) {
    throw new Error("DATABASE_URL_INVALID: DATABASE_URL must be a syntactically valid URL");
  }
  const parsed = new URL(raw);
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL_PROTOCOL_INVALID: DATABASE_URL must use postgres:// or postgresql:// protocol");
  }
  if (!parsed.hostname) {
    throw new Error("DATABASE_URL_HOSTNAME_MISSING: DATABASE_URL must include a valid hostname");
  }
}

/**
 * Call-site assertion for CRON_SECRET (Protected cron route boundary).
 */
export function assertCronSecretValid(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): void {
  const secret = envMap.CRON_SECRET?.trim();
  if (!secret) {
    throw new Error("CRON_SECRET_REQUIRED: CRON_SECRET must be configured to invoke cron tasks");
  }
}

/**
 * Feature assertion for MercadoPago production credentials.
 * Only applicable when production billing is explicitly activated.
 */
export function assertMercadoPagoProductionCredentialsValid(
  envMap: Record<string, string | undefined> = process.env as Record<
    string,
    string | undefined
  >
): void {
  const accessToken = envMap.MP_ACCESS_TOKEN?.trim();
  const webhookSecret = envMap.MP_WEBHOOK_SECRET?.trim();
  if (!accessToken) {
    throw new Error("MP_ACCESS_TOKEN_REQUIRED: MP_ACCESS_TOKEN is required for production MercadoPago billing");
  }
  if (!webhookSecret) {
    throw new Error("MP_WEBHOOK_SECRET_REQUIRED: MP_WEBHOOK_SECRET is required for production MercadoPago billing");
  }
}
