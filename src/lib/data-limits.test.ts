import { describe, test } from "node:test";
import assert from "node:assert";
// @ts-ignore - node requires .ts for strip-types, but tsc complains without allowImportingTsExtensions
import { limitTextWithInfo } from "./data-limits.ts";

const AI_TRUNCATION_SUFFIX =
  "\n\n[Contenido acortado automáticamente. Revisa el texto antes de aprobarlo o usarlo.]";

describe("limitTextWithInfo", () => {
  test("returns original text if length is less than max", () => {
    const result = limitTextWithInfo("hello world", 50);
    assert.deepStrictEqual(result, {
      value: "hello world",
      wasLimited: false,
      originalLength: 11,
      finalLength: 11,
      maxLength: 50,
    });
  });

  test("returns original text if length is equal to max", () => {
    const result = limitTextWithInfo("hello", 5);
    assert.deepStrictEqual(result, {
      value: "hello",
      wasLimited: false,
      originalLength: 5,
      finalLength: 5,
      maxLength: 5,
    });
  });

  test("handles null input safely", () => {
    const result = limitTextWithInfo(null, 50);
    assert.deepStrictEqual(result, {
      value: "",
      wasLimited: false,
      originalLength: 0,
      finalLength: 0,
      maxLength: 50,
    });
  });

  test("handles undefined input safely", () => {
    const result = limitTextWithInfo(undefined, 50);
    assert.deepStrictEqual(result, {
      value: "",
      wasLimited: false,
      originalLength: 0,
      finalLength: 0,
      maxLength: 50,
    });
  });

  test("trims the input text before checking length", () => {
    const result = limitTextWithInfo("   hello   ", 50);
    assert.deepStrictEqual(result, {
      value: "hello",
      wasLimited: false,
      originalLength: 5,
      finalLength: 5,
      maxLength: 50,
    });
  });

  test("truncates text and appends suffix if length is greater than max", () => {
    const text = "A".repeat(200);
    const max = 150;
    const result = limitTextWithInfo(text, max);

    assert.strictEqual(result.wasLimited, true);
    assert.strictEqual(result.originalLength, 200);
    assert.strictEqual(result.maxLength, max);
    assert.ok(result.value.endsWith(AI_TRUNCATION_SUFFIX));

    const expectedValue = "A".repeat(max - AI_TRUNCATION_SUFFIX.length) + AI_TRUNCATION_SUFFIX;
    assert.strictEqual(result.value, expectedValue);
    assert.strictEqual(result.finalLength, expectedValue.length);
  });

  test("handles max being smaller than suffix length gracefully", () => {
    const text = "This is a long text";
    const max = 10;
    const result = limitTextWithInfo(text, max);

    assert.strictEqual(result.wasLimited, true);
    assert.strictEqual(result.originalLength, 19);
    assert.strictEqual(result.maxLength, max);

    assert.strictEqual(result.value, AI_TRUNCATION_SUFFIX);
    assert.strictEqual(result.finalLength, AI_TRUNCATION_SUFFIX.length);
  });
});
