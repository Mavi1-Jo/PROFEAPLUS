import { describe, it, expect } from "vitest";
import { formatRetentionCutoff } from "../data-retention";

describe("formatRetentionCutoff", () => {
  it("formats a standard ISO date correctly", () => {
    const result = formatRetentionCutoff("2023-01-01T12:00:00Z");
    expect(result).toBe("1 ene 2023");
  });

  it("handles different months correctly", () => {
    const result = formatRetentionCutoff("2023-12-31T12:00:00Z");
    expect(result).toBe("31 dic 2023");
  });

  it("handles leap year dates correctly", () => {
    const result = formatRetentionCutoff("2024-02-29T12:00:00Z");
    expect(result).toBe("29 feb 2024");
  });

  it("throws a RangeError for invalid date strings", () => {
    expect(() => formatRetentionCutoff("invalid-date")).toThrow(RangeError);
    expect(() => formatRetentionCutoff("invalid-date")).toThrow("Invalid time value");
  });
});
