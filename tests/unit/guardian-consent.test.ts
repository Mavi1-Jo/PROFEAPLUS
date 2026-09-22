import { describe, it, expect } from "vitest";
import { hashConsentToken } from "@/lib/consent/consent-crypto";
import crypto from "crypto";

describe("P1-06 Guardian Consent Unit Tests", () => {
  it("computes deterministic SHA-256 hash for raw consent tokens", () => {
    const rawToken = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const computed = hashConsentToken(rawToken);
    expect(computed).toBe(expectedHash);
    expect(computed).toHaveLength(64);
  });

  it("trims whitespace before hashing token", () => {
    const rawToken = "  0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ";
    const expectedHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");

    expect(hashConsentToken(rawToken)).toBe(expectedHash);
  });

  it("produces distinct hashes for different tokens", () => {
    const token1 = "token_alpha_12345678901234567890123456789012";
    const token2 = "token_bravo_12345678901234567890123456789012";

    expect(hashConsentToken(token1)).not.toBe(hashConsentToken(token2));
  });
});
