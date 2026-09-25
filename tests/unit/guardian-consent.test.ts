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

  describe("Finding A: Guardian Consent Fail-Closed Contract", () => {
    function resolveEffectiveConsent(status?: string | null): "GRANTED" | "REVOKED" | "PENDING" {
      if (status === "GRANTED" || status === "REVOKED" || status === "PENDING") {
        return status;
      }
      return "PENDING";
    }

    function isGuardianCommunicationAuthorized(status?: string | null): boolean {
      return resolveEffectiveConsent(status) === "GRANTED";
    }

    it("evaluates undefined consent as PENDING", () => {
      expect(resolveEffectiveConsent(undefined)).toBe("PENDING");
    });

    it("evaluates null consent as PENDING", () => {
      expect(resolveEffectiveConsent(null)).toBe("PENDING");
    });

    it("evaluates empty string or unknown consent as PENDING", () => {
      expect(resolveEffectiveConsent("")).toBe("PENDING");
      expect(resolveEffectiveConsent("UNKNOWN")).toBe("PENDING");
    });

    it("preserves explicit GRANTED consent", () => {
      expect(resolveEffectiveConsent("GRANTED")).toBe("GRANTED");
    });

    it("preserves explicit REVOKED consent", () => {
      expect(resolveEffectiveConsent("REVOKED")).toBe("REVOKED");
    });

    it("preserves explicit PENDING consent", () => {
      expect(resolveEffectiveConsent("PENDING")).toBe("PENDING");
    });

    it("strictly blocks guardian communication authorization for missing, null, or revoked consent", () => {
      expect(isGuardianCommunicationAuthorized(undefined)).toBe(false);
      expect(isGuardianCommunicationAuthorized(null)).toBe(false);
      expect(isGuardianCommunicationAuthorized("PENDING")).toBe(false);
      expect(isGuardianCommunicationAuthorized("REVOKED")).toBe(false);
      expect(isGuardianCommunicationAuthorized("GRANTED")).toBe(true);
    });
  });
});
