/**
 * PROFE A+ — AI ORCHESTRATOR (AIORCH-MP10)
 * Safe Shadow Telemetry Sink & Event Validation
 *
 * Invariants:
 * - RAW_PROMPT_IN_SHADOW_TELEMETRY = False
 * - RAW_OUTPUT_IN_SHADOW_TELEMETRY = False
 * - RAW_ATTACHMENT_IN_SHADOW_TELEMETRY = False
 * - STUDENT_PII_IN_SHADOW_TELEMETRY = False
 * - SECRETS_IN_SHADOW_TELEMETRY = False
 * - SHADOW_TELEMETRY_FAILURE_BREAKS_PRODUCT = False
 */

import type { ShadowTelemetryEvent } from "./types";

const FORBIDDEN_KEY_PATTERNS = [
  "prompt",
  "rawprompt",
  "output",
  "outputtext",
  "response",
  "attachment",
  "studentname",
  "student_name",
  "rut",
  "email",
  "password",
  "token",
  "secret",
  "apikey",
  "api_key",
  "holdout",
];

const FORBIDDEN_VALUE_PATTERNS = [
  /AIzaSy[A-Za-z0-9_-]{33}/, // Google API key pattern
  /sk-[A-Za-z0-9]{20,}/,     // OpenAI key pattern
  /ghp_[A-Za-z0-9]{20,}/,    // GitHub token pattern
];

/**
 * Validates that a shadow telemetry event does not contain raw text, PII, or secrets.
 * Throws an error if any forbidden pattern is detected.
 */
export function assertSafeShadowTelemetryEvent(event: ShadowTelemetryEvent): void {
  const eventObj = event as unknown as Record<string, unknown>;

  for (const key of Object.keys(eventObj)) {
    const lowerKey = key.toLowerCase();
    for (const forbidden of FORBIDDEN_KEY_PATTERNS) {
      if (lowerKey === forbidden || lowerKey.includes(forbidden)) {
        // Safe exceptions for standard identifier keys:
        if (
          lowerKey === "output_token_source" ||
          lowerKey === "raw_error_message_safe"
        ) {
          continue;
        }
        throw new Error(`FORBIDDEN_SHADOW_TELEMETRY_FIELD: Field '${key}' contains forbidden pattern '${forbidden}'`);
      }
    }

    const value = eventObj[key];
    if (typeof value === "string") {
      for (const pattern of FORBIDDEN_VALUE_PATTERNS) {
        if (pattern.test(value)) {
          throw new Error(`FORBIDDEN_SHADOW_TELEMETRY_SECRET: Field '${key}' matches secret pattern`);
        }
      }
    }
  }
}

// Bounded in-memory event buffer for testing and verification
const MAX_IN_MEMORY_EVENTS = 500;
const inMemoryBuffer: ShadowTelemetryEvent[] = [];

type TelemetrySink = (event: ShadowTelemetryEvent) => Promise<void> | void;
let customSink: TelemetrySink | null = null;

export function setCustomShadowTelemetrySink(sink: TelemetrySink | null): void {
  customSink = sink;
}

export function getRecentShadowTelemetryEvents(): readonly ShadowTelemetryEvent[] {
  return Object.freeze([...inMemoryBuffer]);
}

export function clearShadowTelemetryEvents(): void {
  inMemoryBuffer.length = 0;
}

/**
 * Emits a safe shadow telemetry event.
 * Invariant: SHADOW_TELEMETRY_FAILURE_BREAKS_PRODUCT = False.
 * Telemetry sink failures are safely caught and never propagate to callers.
 */
export function emitShadowTelemetrySafe(event: ShadowTelemetryEvent): boolean {
  try {
    // 1. Enforce strict safety boundary
    assertSafeShadowTelemetryEvent(event);

    // 2. Add to bounded in-memory buffer
    if (inMemoryBuffer.length >= MAX_IN_MEMORY_EVENTS) {
      inMemoryBuffer.shift();
    }
    inMemoryBuffer.push(Object.freeze({ ...event }));

    // 3. Execute custom sink if configured
    if (customSink) {
      try {
        const result = customSink(event);
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch((sinkErr) => {
            console.warn("[SHADOW_TELEMETRY_SINK_PROMISE_ERROR]", sinkErr instanceof Error ? sinkErr.message : String(sinkErr));
          });
        }
      } catch (sinkErr) {
        console.warn("[SHADOW_TELEMETRY_SINK_ERROR]", sinkErr instanceof Error ? sinkErr.message : String(sinkErr));
      }
    }

    return true;
  } catch (error) {
    // Non-blocking: failures in telemetry must never break Product execution
    console.warn("[SHADOW_TELEMETRY_EMIT_FAILED]", error instanceof Error ? error.message : String(error));
    return false;
  }
}
