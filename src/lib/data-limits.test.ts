import { expect, test, describe } from "vitest";
import { limitText } from "./data-limits";

describe("limitText", () => {
  test("returns original text when length is less than max", () => {
    expect(limitText("hello", 10)).toBe("hello");
  });

  test("returns original text when length is equal to max", () => {
    expect(limitText("hello", 5)).toBe("hello");
  });

  test("truncates text when length is greater than max", () => {
    expect(limitText("hello world", 5)).toBe("hello");
  });

  test("handles empty string correctly", () => {
    expect(limitText("", 5)).toBe("");
  });

  test("returns empty string when max is 0", () => {
    expect(limitText("hello", 0)).toBe("");
  });

  test("handles negative max length gracefully", () => {
    // Array.prototype.slice with a negative end index extracts from the end of the sequence.
    // Wait, the code is: `return text.length <= max ? text : text.slice(0, max);`
    // "hello".length <= -2 -> false
    // "hello".slice(0, -2) -> "hel"
    // Oh, string.slice(0, -2) works like that.
    // It's probably best to test what it currently does, or maybe `max` shouldn't be negative in practice.
    expect(limitText("hello", -2)).toBe("hel");
  });

  test("handles extremely long text", () => {
    const longText = "a".repeat(10000);
    expect(limitText(longText, 100)).toBe("a".repeat(100));
  });
});
