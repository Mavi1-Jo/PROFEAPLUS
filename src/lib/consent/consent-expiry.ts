/**
 * Consent Expiry Contract & Validation (P2-04)
 * Canonical policy: Default 7 days, Maximum 30 days (R5_EXTERNAL_SECURITY_POLICY).
 */

export const CONSENT_EXPIRY_DEFAULT_DAYS = 7;
export const MAX_CONSENT_LINK_DAYS = 30;

export function validateConsentExpiryDays(days: unknown): number {
  if (typeof days !== "number" || !Number.isFinite(days) || !Number.isInteger(days)) {
    throw new Error("INVALID_EXPIRES_IN_DAYS: El número de días debe ser un entero finito.");
  }
  if (days < 1 || days > MAX_CONSENT_LINK_DAYS) {
    throw new Error(`INVALID_EXPIRES_IN_DAYS: El número de días debe estar entre 1 y ${MAX_CONSENT_LINK_DAYS}.`);
  }
  return days;
}
