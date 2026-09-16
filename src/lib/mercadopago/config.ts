import { assertEnvironmentValid, resolveCanonicalAppOrigin } from "@/lib/env";
import { PLANS, CANONICAL_PRICING_POLICY } from "@/lib/plans";

/**
 * Authoritative Canonical Governance Policy Constants for MercadoPago
 * These constants are actively enforced at runtime.
 */
export const MERCADOPAGO_PRODUCTION_CONFIGURATION_PENDING = true;
export const READY_FOR_REAL_PRODUCTION_CHARGING = false;

export type MercadoPagoEnvironment = "production" | "staging" | "development" | "test";
export type MercadoPagoTokenClass = "test" | "live" | "missing" | "unknown";

export interface MercadoPagoRuntimeSafeResult {
  ok: true;
  environment: MercadoPagoEnvironment;
  tokenClass: MercadoPagoTokenClass;
  accessToken: string;
}

export interface MercadoPagoProductionReadiness {
  ok: boolean;
  reason?: string;
  checks: {
    trustedRuntimeIsProduction: boolean;
    credentialsValid: boolean;
    canonicalOriginValid: boolean;
    billingActivationAuthorityEnabled: boolean;
    planConfigValid: boolean;
  };
}

/**
 * Checks whether explicit staging checkout flag is set in environment.
 */
export function isMercadoPagoStagingEnabled(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): boolean {
  return envMap.NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT === "true";
}

/**
 * Resolves current MercadoPago environment with absolute Production precedence.
 * Rule: process.env.NODE_ENV === "production" ALWAYS resolves to "production".
 * Staging flags can NEVER convert a Production environment into staging.
 */
export function getMercadoPagoEnvironment(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): MercadoPagoEnvironment {
  const nodeEnv = envMap.NODE_ENV ?? "";

  // 1. ABSOLUTE PRODUCTION PRECEDENCE
  if (nodeEnv === "production") {
    return "production";
  }

  // 2. Automated test environment
  if (nodeEnv === "test") {
    return "test";
  }

  // 3. Staging mode outside production
  if (isMercadoPagoStagingEnabled(envMap)) {
    return "staging";
  }

  return "development";
}

/**
 * Deterministically classifies token class without logging or leaking token value.
 */
export function classifyMercadoPagoToken(token?: string | null): MercadoPagoTokenClass {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return "missing";
  }
  const trimmed = token.trim();
  if (trimmed.startsWith("TEST-")) {
    return "test";
  }
  if (trimmed.startsWith("APP_USR-")) {
    return "live";
  }
  return "unknown";
}

/**
 * Evaluates whether MercadoPago is technically and operationally ready for production charging.
 * Fail-closed: missing credentials, test token, invalid origin, missing activation flag,
 * or non-production runtime return ok: false with explicit reason.
 */
export function checkMercadoPagoProductionReadiness(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): MercadoPagoProductionReadiness {
  const env = getMercadoPagoEnvironment(envMap);
  const token = envMap.MP_ACCESS_TOKEN;
  const tokenClass = classifyMercadoPagoToken(token);
  const isProd = env === "production";
  const credentialsValid = isProd && tokenClass === "live";

  let canonicalOriginValid = false;
  try {
    const origin = resolveCanonicalAppOrigin(envMap);
    canonicalOriginValid = origin.startsWith("https://");
  } catch {
    canonicalOriginValid = false;
  }

  // Explicit server-side billing activation authority (defaults to false for SAFE-OFF)
  const billingActivationAuthorityEnabled =
    envMap.MP_ENABLE_PRODUCTION_BILLING === "true" ||
    envMap.ENABLE_REAL_PRODUCTION_BILLING === "true";

  const chilePlan = CANONICAL_PRICING_POLICY.checkoutByMarket.CL;
  const planConfigValid =
    chilePlan.monthlyAmount === 22000 &&
    chilePlan.currency === "CLP" &&
    Boolean(PLANS["profeaplus"]);

  const allPassed =
    isProd &&
    credentialsValid &&
    canonicalOriginValid &&
    billingActivationAuthorityEnabled &&
    planConfigValid;

  let reason: string | undefined;
  if (!isProd) {
    reason = "Trusted runtime is not production";
  } else if (!credentialsValid) {
    reason = "Production credentials missing or invalid token class (APP_USR-* required)";
  } else if (!canonicalOriginValid) {
    reason = "Canonical application origin invalid or insecure (HTTPS required)";
  } else if (!billingActivationAuthorityEnabled) {
    reason = "Production billing activation authority not enabled (operational safe-off)";
  } else if (!planConfigValid) {
    reason = "Product plan configuration invalid";
  }

  return {
    ok: allPassed,
    reason,
    checks: {
      trustedRuntimeIsProduction: isProd,
      credentialsValid,
      canonicalOriginValid,
      billingActivationAuthorityEnabled,
      planConfigValid,
    },
  };
}

/**
 * Central fail-closed runtime safety guard for MercadoPago.
 * Enforces:
 * 1. Global environment validity via assertEnvironmentValid().
 * 2. Mandatory token presence and valid token class (missing/unknown blocked everywhere).
 * 3. Absolute production precedence (staging flag in production is blocked).
 * 4. Token-class isolation (TEST-* forbidden in prod; APP_USR-* forbidden outside prod).
 * 5. Non-staging development block (development without staging flag cannot create remote MP client).
 * 6. Canonical governance enforcement (production charging blocked while pending/not ready).
 */
export function assertMercadoPagoRuntimeSafe(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): MercadoPagoRuntimeSafeResult {
  // 1. Validate global environment contract
  assertEnvironmentValid(envMap);

  const environment = getMercadoPagoEnvironment(envMap);
  const stagingFlag = isMercadoPagoStagingEnabled(envMap);
  const token = envMap.MP_ACCESS_TOKEN;
  const tokenClass = classifyMercadoPagoToken(token);

  // 2. Mandatory credential class invariants (Fail closed everywhere)
  if (tokenClass === "missing") {
    throw new Error(
      "MERCADOPAGO_SAFETY_VIOLATION: Missing MercadoPago access token."
    );
  }
  if (tokenClass === "unknown") {
    throw new Error(
      "MERCADOPAGO_SAFETY_VIOLATION: Invalid or unknown credential class."
    );
  }

  // 3. Production Safety Invariants
  if (environment === "production") {
    if (stagingFlag) {
      throw new Error(
        "MERCADOPAGO_SAFETY_VIOLATION: Staging checkout flag (NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT) is strictly forbidden in production."
      );
    }

    if (tokenClass === "test") {
      throw new Error(
        "MERCADOPAGO_SAFETY_VIOLATION: Test credential class (TEST-*) is forbidden in production environment."
      );
    }

    // Canonical governance invariants & production readiness
    const readiness = checkMercadoPagoProductionReadiness(envMap);
    if (!readiness.ok) {
      throw new Error(
        `MERCADOPAGO_SAFETY_VIOLATION: Production charging is pending owner configuration and disabled. (${readiness.reason})`
      );
    }
  }

  // 4. Non-Production Safety Invariants
  if (environment !== "production") {
    if (tokenClass === "live") {
      throw new Error(
        "MERCADOPAGO_SAFETY_VIOLATION: Live production credentials (APP_USR-*) are forbidden outside production environment."
      );
    }

    // Development without explicit staging flag must not create remote MP clients
    if (environment === "development" && !stagingFlag) {
      throw new Error(
        "MERCADOPAGO_SAFETY_VIOLATION: Remote MercadoPago operations in development require explicit staging mode (NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT=true)."
      );
    }

    // In staging or test mode, token must be test class
    if (tokenClass !== "test") {
      throw new Error(
        "MERCADOPAGO_SAFETY_VIOLATION: Invalid credential class for non-production environment (TEST-* required)."
      );
    }
  }

  return {
    ok: true,
    environment,
    tokenClass,
    accessToken: token!,
  };
}

/**
 * Asserts that MercadoPago operations are never executed in production under current governance.
 */
export function assertMercadoPagoNotProduction(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): void {
  const env = getMercadoPagoEnvironment(envMap);
  if (env === "production") {
    throw new Error("MercadoPago API call blocked: Production environment detected.");
  }
}

/**
 * Validates if the necessary server-side configuration exists to safely initiate staging payment.
 */
export function isMercadoPagoConfiguredForStaging(
  envMap: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): boolean {
  if (!isMercadoPagoStagingEnabled(envMap)) return false;
  const env = getMercadoPagoEnvironment(envMap);
  if (env === "production") return false;
  const tokenClass = classifyMercadoPagoToken(envMap.MP_ACCESS_TOKEN);
  return tokenClass === "test";
}
