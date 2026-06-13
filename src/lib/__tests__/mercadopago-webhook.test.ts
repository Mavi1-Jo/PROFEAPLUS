import { describe, it } from "node:test";
import assert from "node:assert";
import {
  verifyMercadoPagoWebhookSignature,
  parseMercadoPagoSignature,
  buildMercadoPagoSignatureTemplate,
} from "../mercadopago-webhook";
import crypto from "node:crypto";

describe("parseMercadoPagoSignature", () => {
  it("returns empty object if header is null", () => {
    assert.deepEqual(parseMercadoPagoSignature(null), {});
  });

  it("parses valid header with ts and v1", () => {
    assert.deepEqual(parseMercadoPagoSignature("ts=123,v1=abc"), {
      ts: "123",
      v1: "abc",
    });
  });

  it("handles extra whitespace", () => {
    assert.deepEqual(parseMercadoPagoSignature("  ts = 123  ,  v1 = abc  "), {
      ts: "123",
      v1: "abc",
    });
  });

  it("ignores unknown keys", () => {
    assert.deepEqual(parseMercadoPagoSignature("ts=123,v1=abc,v2=def"), {
      ts: "123",
      v1: "abc",
    });
  });

  it("handles values with equal signs", () => {
    assert.deepEqual(parseMercadoPagoSignature("ts=123,v1=abc=def"), {
      ts: "123",
      v1: "abc=def",
    });
  });
});

describe("buildMercadoPagoSignatureTemplate", () => {
  it("builds full template", () => {
    assert.strictEqual(
      buildMercadoPagoSignatureTemplate({
        dataId: "123",
        requestId: "req-456",
        ts: "789",
      }),
      "id:123;request-id:req-456;ts:789;"
    );
  });

  it("builds template without dataId", () => {
    assert.strictEqual(
      buildMercadoPagoSignatureTemplate({
        requestId: "req-456",
        ts: "789",
      }),
      "request-id:req-456;ts:789;"
    );
  });

  it("builds template without requestId", () => {
    assert.strictEqual(
      buildMercadoPagoSignatureTemplate({
        dataId: "123",
        ts: "789",
      }),
      "id:123;ts:789;"
    );
  });

  it("builds template without ts", () => {
    assert.strictEqual(
      buildMercadoPagoSignatureTemplate({
        dataId: "123",
        requestId: "req-456",
      }),
      "id:123;request-id:req-456;"
    );
  });

  it("returns empty string if no parts provided", () => {
    assert.strictEqual(buildMercadoPagoSignatureTemplate({}), "");
  });
});

describe("verifyMercadoPagoWebhookSignature", () => {
  it("returns an error if the secret is missing", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "ts=123,v1=abc",
      requestId: "123",
      dataId: "456",
      secret: undefined,
    });

    assert.deepEqual(result, { ok: false, reason: "missing_secret" });
  });

  it("returns an error if the secret is empty string", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "ts=123,v1=abc",
      requestId: "123",
      dataId: "456",
      secret: "",
    });

    assert.deepEqual(result, { ok: false, reason: "missing_secret" });
  });

  it("returns an error if the secret contains only whitespace", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "ts=123,v1=abc",
      requestId: "123",
      dataId: "456",
      secret: "   ",
    });

    assert.deepEqual(result, { ok: false, reason: "missing_secret" });
  });

  it("returns an error if signatureHeader is missing", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: null,
      requestId: "123",
      dataId: "456",
      secret: "secret",
    });

    assert.deepEqual(result, { ok: false, reason: "missing_signature_parts" });
  });

  it("returns an error if signatureHeader is missing ts", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "v1=abc",
      requestId: "123",
      dataId: "456",
      secret: "secret",
    });

    assert.deepEqual(result, { ok: false, reason: "missing_signature_parts" });
  });

  it("returns an error if signatureHeader is missing v1", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "ts=123",
      requestId: "123",
      dataId: "456",
      secret: "secret",
    });

    assert.deepEqual(result, { ok: false, reason: "missing_signature_parts" });
  });

  it("returns an error if signature length mismatch", () => {
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: "ts=123,v1=abc",
      requestId: "123",
      dataId: "456",
      secret: "secret",
    });

    assert.deepEqual(result, { ok: false, reason: "signature_length_mismatch" });
  });

  it("returns an error if signature mismatch", () => {
    const invalidV1 = "0".repeat(64);
    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: `ts=123,v1=${invalidV1}`,
      requestId: "123",
      dataId: "456",
      secret: "secret",
    });

    assert.deepEqual(result, { ok: false, reason: "signature_mismatch" });
  });

  it("returns an error if signature has invalid format", () => {
    const originalTimingSafeEqual = crypto.timingSafeEqual;
    crypto.timingSafeEqual = () => {
      throw new Error("mock error");
    };

    const validV1 = "0".repeat(64);
    try {
      const result = verifyMercadoPagoWebhookSignature({
        signatureHeader: `ts=123,v1=${validV1}`,
        requestId: "123",
        dataId: "456",
        secret: "secret",
      });

      assert.deepEqual(result, { ok: false, reason: "invalid_signature_format" });
    } finally {
      crypto.timingSafeEqual = originalTimingSafeEqual;
    }
  });

  it("returns ok for valid signature", () => {
    const ts = "123";
    const dataId = "456";
    const requestId = "req-789";
    const secret = "my-secret-key";

    const template = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac("sha256", secret).update(template).digest("hex");

    const result = verifyMercadoPagoWebhookSignature({
      signatureHeader: `ts=${ts},v1=${v1}`,
      requestId,
      dataId,
      secret,
    });

    assert.deepEqual(result, { ok: true });
  });
});
