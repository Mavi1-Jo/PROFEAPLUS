import { describe, it, expect, vi, afterEach } from "vitest";
import { verifyMercadoPagoWebhookSignature, buildMercadoPagoSignatureTemplate } from "./mercadopago-webhook";
import crypto from "node:crypto";

describe("mercadopago-webhook", () => {
  describe("verifyMercadoPagoWebhookSignature", () => {
    const secret = "test_secret_key";
    const dataId = "123456";
    const requestId = "req_789";
    const ts = "1620000000";

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const generateValidSignature = (template: string, secretKey: string) => {
      return crypto.createHmac("sha256", secretKey).update(template).digest("hex");
    };

    it("should return missing_secret if secret is not provided", () => {
      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts},v1=somehash`,
        requestId,
        dataId,
        secret: "",
      });
      expect(result).toEqual({ ok: false, reason: "missing_secret" });
    });

    it("should return missing_signature_parts if header is invalid", () => {
      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts}`, // missing v1
        requestId,
        dataId,
        secret,
      });
      expect(result).toEqual({ ok: false, reason: "missing_signature_parts" });
    });

    it("should return missing_signature_parts if header is null", () => {
      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: null,
        requestId,
        dataId,
        secret,
      });
      expect(result).toEqual({ ok: false, reason: "missing_signature_parts" });
    });

    it("should return ok for a valid signature", () => {
      const template = buildMercadoPagoSignatureTemplate({ dataId, requestId, ts });
      const validHash = generateValidSignature(template, secret);

      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts},v1=${validHash}`,
        requestId,
        dataId,
        secret,
      });
      expect(result).toEqual({ ok: true });
    });

    it("should return signature_mismatch for an invalid signature", () => {
      const template = buildMercadoPagoSignatureTemplate({ dataId, requestId, ts });
      // Tamper with the hash by flipping one character
      let tamperedHash = generateValidSignature(template, secret);
      tamperedHash = (tamperedHash[0] === '0' ? '1' : '0') + tamperedHash.slice(1);

      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts},v1=${tamperedHash}`,
        requestId,
        dataId,
        secret,
      });
      expect(result).toEqual({ ok: false, reason: "signature_mismatch" });
    });

    it("should return signature_length_mismatch for a signature of different length", () => {
      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts},v1=badlengthhash`,
        requestId,
        dataId,
        secret,
      });
      expect(result).toEqual({ ok: false, reason: "signature_length_mismatch" });
    });

    it("should return invalid_signature_format if an exception occurs during comparison", () => {
      vi.spyOn(crypto, 'timingSafeEqual').mockImplementation(() => {
        throw new TypeError("Mocked TypeError for timingSafeEqual");
      });

      const template = buildMercadoPagoSignatureTemplate({ dataId, requestId, ts });
      const validHash = generateValidSignature(template, secret);

      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=${ts},v1=${validHash}`,
        requestId,
        dataId,
        secret,
      });

      expect(result).toEqual({ ok: false, reason: "invalid_signature_format" });
    });

  });
});
