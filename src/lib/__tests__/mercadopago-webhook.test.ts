import { describe, it, expect } from "vitest";
import { parseMercadoPagoSignature } from "../mercadopago-webhook";

describe("parseMercadoPagoSignature", () => {
  it("should parse a valid header correctly", () => {
    const header = "ts=1710000000,v1=abcdef123456";
    const result = parseMercadoPagoSignature(header);
    expect(result).toEqual({ ts: "1710000000", v1: "abcdef123456" });
  });

  it("should return an empty object if header is null", () => {
    const result = parseMercadoPagoSignature(null);
    expect(result).toEqual({});
  });

  it("should return an empty object if header is empty string", () => {
    const result = parseMercadoPagoSignature("");
    expect(result).toEqual({});
  });

  it("should handle extraneous whitespaces correctly", () => {
    const header = " ts = 1710000000 , v1 = abcdef123456 ";
    const result = parseMercadoPagoSignature(header);
    expect(result).toEqual({ ts: "1710000000", v1: "abcdef123456" });
  });

  it("should ignore unknown keys", () => {
    const header = "ts=1710000000,v1=abcdef123456,v2=ignored";
    const result = parseMercadoPagoSignature(header);
    expect(result).toEqual({ ts: "1710000000", v1: "abcdef123456" });
  });

  it("should handle values with equal signs correctly", () => {
    const header = "ts=1710000000,v1=abc=def=123";
    const result = parseMercadoPagoSignature(header);
    expect(result).toEqual({ ts: "1710000000", v1: "abc=def=123" });
  });

  it("should handle missing ts or v1", () => {
    const header1 = "ts=1710000000";
    expect(parseMercadoPagoSignature(header1)).toEqual({ ts: "1710000000" });

    const header2 = "v1=abcdef123456";
    expect(parseMercadoPagoSignature(header2)).toEqual({ v1: "abcdef123456" });
  });
});
