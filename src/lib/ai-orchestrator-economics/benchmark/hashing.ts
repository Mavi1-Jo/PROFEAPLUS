/**
 * PROFE A+ — AI ORCHESTRATOR ECONOMICS (AIORCH-ECO-P2)
 * Canonical JSON Serializer & SHA-256 Benchmark Hashing
 *
 * Deterministic hashing invariant:
 * Same logical canonical payload -> same hash regardless of object key insertion order.
 */

import { createHash } from "node:crypto";

/**
 * Recursively normalizes an arbitrary value into a canonically sorted structure:
 * - Objects: keys are sorted lexicographically
 * - Arrays: preserved in original sequence with normalized items
 * - Primitives: unchanged
 */
export function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }

  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const sortedObject: Record<string, unknown> = {};

  for (const key of sortedKeys) {
    const val = record[key];
    if (val !== undefined) {
      sortedObject[key] = canonicalizeValue(val);
    }
  }

  return sortedObject;
}

/**
 * Produces a deterministic canonical JSON string.
 */
export function stringifyCanonicalJson(value: unknown): string {
  const normalized = canonicalizeValue(value);
  return JSON.stringify(normalized);
}

/**
 * Computes a deterministic SHA-256 hash over an arbitrary payload.
 */
export function createBenchmarkCanonicalHash(payload: unknown): string {
  const canonicalJson = stringifyCanonicalJson(payload);
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}
