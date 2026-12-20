import { describe, it, expect } from "vitest";
import {
  assertAiJsonMatchesSchema,
  AiGatewayInvalidOutputError,
  type AiGatewayJsonSchema,
} from "@/lib/ai/provider-gateway";

// PROFEA-720: structured AI output must fail closed when invalid, truncated or incomplete.
const schema: AiGatewayJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    level: { type: "string", enum: ["basic", "advanced"] },
    score: { type: "number" },
    count: { type: "integer" },
    done: { type: "boolean" },
    items: { type: "array", items: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  },
  required: ["title", "items"],
};

describe("PROFEA-720 assertAiJsonMatchesSchema", () => {
  it("accepts a conforming payload (extra fields allowed)", () => {
    expect(() =>
      assertAiJsonMatchesSchema(
        JSON.stringify({ title: "t", level: "basic", score: 1.5, count: 2, done: true, items: [{ id: "a" }], extra: 1 }),
        schema
      )
    ).not.toThrow();
  });

  it("rejects invalid JSON text", () => {
    expect(() => assertAiJsonMatchesSchema("no es json", schema)).toThrow(AiGatewayInvalidOutputError);
  });

  it("rejects truncated JSON", () => {
    expect(() => assertAiJsonMatchesSchema('{"title":"t","items":[{"id":"a"', schema)).toThrow(/not valid JSON/);
  });

  it("rejects missing or null required fields", () => {
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ items: [] }), schema)).toThrow(/title: required/);
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: null, items: [] }), schema)).toThrow(/title: required/);
  });

  it("rejects wrong types, enum violations and nested missing fields", () => {
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: 3, items: [] }), schema)).toThrow(/expected string/);
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: "t", items: [], level: "x" }), schema)).toThrow(/enum/);
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: "t", items: [], count: 1.2 }), schema)).toThrow(/integer/);
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: "t", items: [{}] }), schema)).toThrow(/items\[0\]\.id/);
    expect(() => assertAiJsonMatchesSchema(JSON.stringify({ title: "t", items: "no" }), schema)).toThrow(/expected array/);
  });

  it("rejects a non-object root and never echoes the model output", () => {
    expect(() => assertAiJsonMatchesSchema("[]", schema)).toThrow(/expected object/);
    try {
      assertAiJsonMatchesSchema("SECRET-STUDENT-NAME {", schema);
    } catch (e) {
      expect((e as Error).message).not.toContain("SECRET-STUDENT-NAME");
    }
  });
});
