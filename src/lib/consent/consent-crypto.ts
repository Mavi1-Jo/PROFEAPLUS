import crypto from "crypto";

/**
 * Computes deterministic SHA-256 hash for raw consent tokens.
 * Only the hash is ever stored in the database.
 */
export function hashConsentToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}
