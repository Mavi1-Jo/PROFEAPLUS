import assert from "node:assert";
import { test, describe } from "node:test";
import { sanitizeFilename } from "./document-export";

describe("sanitizeFilename", () => {
  test("replaces accents correctly", () => {
    assert.strictEqual(sanitizeFilename("áéíóú"), "aeiou");
    assert.strictEqual(sanitizeFilename("ÁÉÍÓÚ"), "AEIOU");
    assert.strictEqual(sanitizeFilename("ñÑ"), "nN");
    assert.strictEqual(sanitizeFilename("café"), "cafe");
    assert.strictEqual(sanitizeFilename("pingüino"), "pinguino");
    assert.strictEqual(sanitizeFilename("àèìòù"), "aeiou");
  });

  test("removes invalid characters", () => {
    assert.strictEqual(sanitizeFilename("hello!@#$%^&*()world"), "helloworld");
    assert.strictEqual(sanitizeFilename("doc?name*"), "docname");
    assert.strictEqual(sanitizeFilename("file/name\\with|pipes"), "filenamewithpipes");
  });

  test("replaces spaces with underscores", () => {
    assert.strictEqual(sanitizeFilename("hello world"), "hello_world");
    assert.strictEqual(sanitizeFilename("hello   world"), "hello_world");
    assert.strictEqual(sanitizeFilename("  hello  world  "), "hello_world");
  });

  test("keeps valid characters", () => {
    assert.strictEqual(sanitizeFilename("valid_file-name123"), "valid_file-name123");
    assert.strictEqual(sanitizeFilename("MY_FILE_001"), "MY_FILE_001");
  });

  test("limits length to 80 characters", () => {
    const longName = "a".repeat(100);
    const sanitized = sanitizeFilename(longName);
    assert.strictEqual(sanitized.length, 80);
    assert.strictEqual(sanitized, "a".repeat(80));
  });

  test("trims leading and trailing underscores", () => {
    assert.strictEqual(sanitizeFilename("___hello___"), "hello");
    assert.strictEqual(sanitizeFilename("_hello_"), "hello");
    assert.strictEqual(sanitizeFilename("hello___world"), "hello___world"); // middle underscores are kept
  });

  test("returns 'documento' for empty or invalid strings", () => {
    assert.strictEqual(sanitizeFilename(""), "documento");
    assert.strictEqual(sanitizeFilename("   "), "documento");
    assert.strictEqual(sanitizeFilename("!@#$%"), "documento");
    assert.strictEqual(sanitizeFilename("___"), "documento");
  });

  test("handles combinations of rules", () => {
    assert.strictEqual(sanitizeFilename("  ¡Atención! Archivo #1  "), "Atencion_Archivo_1");
  });
});
