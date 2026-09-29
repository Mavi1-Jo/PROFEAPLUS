import { createHmac } from "crypto";

/**
 * Resolves the server-only HMAC secret for ARCOP rate-limiting.
 * Final canonical contract (R5.3 Section 15):
 * - ARCOP_HMAC_SECRET ONLY.
 * - Zero fallback to ARCOP_RATE_LIMIT_SECRET.
 * - Zero fallback to SUPABASE_SERVICE_ROLE_KEY.
 * - Zero hardcoded runtime or test secret inside production helper.
 * - Fails closed in ANY environment if ARCOP_HMAC_SECRET is missing.
 */
export function getArcopHmacSecret(): string {
  const secret = process.env.ARCOP_HMAC_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error("MISSING_ARCOP_SECRET: ARCOP_HMAC_SECRET is not configured.");
  }
  return secret.trim();
}

/**
 * Extracts and normalizes client IP for abuse rate-limiting from Vercel-controlled platform headers.
 * Canonical priority on Vercel deployment (R5.3 Section 16):
 * 1. x-vercel-forwarded-for (Vercel-controlled header, sanitized at edge)
 * 2. x-real-ip (platform proxy fallback)
 * 3. x-forwarded-for (first upstream entry)
 * 4. 127.0.0.1 (local fallback)
 */
export function extractClientIp(headerMap: Headers): string {
  const vercelIp = headerMap.get("x-vercel-forwarded-for");
  if (vercelIp && vercelIp.trim().length > 0) {
    return vercelIp.split(",")[0].trim();
  }

  const realIp = headerMap.get("x-real-ip");
  if (realIp && realIp.trim().length > 0) {
    return realIp.trim();
  }

  const forwarded = headerMap.get("x-forwarded-for");
  if (forwarded && forwarded.trim().length > 0) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "127.0.0.1";
}

/**
 * Computes non-reversible HMAC-SHA256 composite fingerprint for durable rate-limiting (P2-03, R5.3).
 * Binds Vercel-controlled network identifier with the normalized requester email to prevent header spoofing.
 * Raw IP is NEVER persisted to the database.
 */
export function computeArcopFingerprint(networkId: string, email: string): string {
  const secret = getArcopHmacSecret();
  const normNetwork = (networkId || "127.0.0.1").trim().toLowerCase();
  const normEmail = (email || "").trim().toLowerCase();
  const composite = `${normNetwork}|${normEmail}`;
  return createHmac("sha256", secret).update(composite).digest("hex");
}
