/**
 * Safe configuration layer for MercadoPago.
 * Ensures we don't accidentally leak tokens to the client or run real payments in development.
 */

export function isMercadoPagoStagingEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT === "true";
}

export function getMercadoPagoEnvironment(): "production" | "staging" | "development" {
  if (process.env.NODE_ENV === "development") {
    return "development";
  }
  
  if (isMercadoPagoStagingEnabled()) {
    return "staging";
  }
  
  return "production";
}

export function assertMercadoPagoNotProduction() {
  if (getMercadoPagoEnvironment() === "production") {
    throw new Error("MercadoPago API call blocked: Production environment detected.");
  }
}

/**
 * Validates if the necessary server-side configuration exists to initiate a payment.
 * Returns true if safe to proceed, false otherwise.
 */
export function isMercadoPagoConfiguredForStaging(): boolean {
  if (!isMercadoPagoStagingEnabled()) return false;
  // Make sure we have an access token on the server (even if sandbox)
  if (!process.env.MP_ACCESS_TOKEN) return false;
  
  return true;
}
