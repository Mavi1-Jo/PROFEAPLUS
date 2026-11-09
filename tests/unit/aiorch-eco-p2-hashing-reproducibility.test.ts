import { describe, it, expect } from "vitest";
import {
  createBenchmarkCanonicalHash,
  canonicalizeValue,
  stringifyCanonicalJson,
} from "@/lib/ai-orchestrator-economics/benchmark/hashing";

describe("AIORCH-ECO-P2 Unit: Canonical Hashing & Reproducibility", () => {
  it("generates identical SHA-256 hash regardless of object key insertion order", () => {
    const payloadA = {
      beta: 2,
      alpha: 1,
      nested: {
        z: "last",
        a: "first",
      },
    };

    const payloadB = {
      nested: {
        a: "first",
        z: "last",
      },
      alpha: 1,
      beta: 2,
    };

    const hashA = createBenchmarkCanonicalHash(payloadA);
    const hashB = createBenchmarkCanonicalHash(payloadB);

    expect(hashA).toBe(hashB);
    expect(hashA.length).toBe(64); // Valid SHA-256 hex string
  });

  it("preserves array ordering strictly while canonicalizing nested objects", () => {
    const arrA = [{ y: 2, x: 1 }, { b: 4, a: 3 }];
    const arrB = [{ x: 1, y: 2 }, { a: 3, b: 4 }];
    const arrSwapped = [{ a: 3, b: 4 }, { x: 1, y: 2 }];

    expect(createBenchmarkCanonicalHash(arrA)).toBe(createBenchmarkCanonicalHash(arrB));
    expect(createBenchmarkCanonicalHash(arrA)).not.toBe(createBenchmarkCanonicalHash(arrSwapped));
  });

  it("produces distinct hashes for materially different payloads", () => {
    const fixture1 = {
      prompt: "Generar rúbrica de matemáticas 5to básico",
      maxTokens: 2000,
    };

    const fixture2 = {
      prompt: "Generar rúbrica de lenguaje 5to básico",
      maxTokens: 2000,
    };

    expect(createBenchmarkCanonicalHash(fixture1)).not.toBe(createBenchmarkCanonicalHash(fixture2));
  });

  it("correctly handles primitive values, booleans, and nulls", () => {
    expect(canonicalizeValue(null)).toBe(null);
    expect(canonicalizeValue(123)).toBe(123);
    expect(canonicalizeValue("test")).toBe("test");
    expect(canonicalizeValue(true)).toBe(true);

    const json = stringifyCanonicalJson({ b: true, a: null, c: 42 });
    expect(json).toBe('{"a":null,"b":true,"c":42}');
  });
});
