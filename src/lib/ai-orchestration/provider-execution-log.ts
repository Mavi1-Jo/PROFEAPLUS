import {
  AiModelAlias,
  AiProviderExecutionLogEvent,
  AiProviderExecutionLogEventType,
  AiProviderKey
} from "./types";
import { AiOperationKey } from "./operation-keys";
import { randomUUID } from "node:crypto";

export function sanitizeProviderExecutionOutputPreview(value: string): string {
  if (!value) return "";
  
  let sanitized = value.trim();
  
  // Truncate to 160
  if (sanitized.length > 160) {
    sanitized = sanitized.substring(0, 160) + "...";
  }

  // Remove specific forbidden strings
  sanitized = sanitized.replace(/AIza[a-zA-Z0-9_-]+/g, "[REDACTED_API_KEY]");
  sanitized = sanitized.replace(/sk-[a-zA-Z0-9_-]+/g, "[REDACTED_API_KEY]");
  sanitized = sanitized.replace(/Bearer\s+[a-zA-Z0-9_.-]+/g, "[REDACTED_BEARER]");

  // Basic regex for email
  sanitized = sanitized.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]");
  
  // Basic regex for phones (numbers with + and spaces/dashes)
  sanitized = sanitized.replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{4}/g, "[REDACTED_PHONE]");

  // Basic regex for RUT (Chile)
  sanitized = sanitized.replace(/\b\d{1,2}\.\d{3}\.\d{3}[-][0-9kK]\b/g, "[REDACTED_RUT]");
  sanitized = sanitized.replace(/\b\d{7,8}[-][0-9kK]\b/g, "[REDACTED_RUT]");

  return sanitized;
}

export function validateProviderExecutionLogEvent(
  event: AiProviderExecutionLogEvent
): readonly string[] {
  const errors: string[] = [];

  if (event.outputPreview) {
    if (event.outputPreview.includes("AIza")) errors.push("outputPreview contains AIza");
    if (event.outputPreview.includes("sk-")) errors.push("outputPreview contains sk-");
    if (event.outputPreview.includes("Bearer ")) errors.push("outputPreview contains Bearer");
    if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(event.outputPreview)) {
      errors.push("outputPreview contains email");
    }
  }

  if (event.apiKeyWasPersisted) errors.push("apiKeyWasPersisted must be false");
  if (event.touchedProduction) errors.push("touchedProduction must be false");
  if (event.touchedDatabase) errors.push("touchedDatabase must be false");
  if (event.touchedSupabase) errors.push("touchedSupabase must be false");

  return errors;
}

export function createAiProviderExecutionLogEvent(input: {
  readonly eventType: AiProviderExecutionLogEventType;
  readonly provider: AiProviderKey;
  readonly operationKey?: AiOperationKey;
  readonly modelAlias?: AiModelAlias;
  readonly modelKey?: string;
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly outputPreview?: string;
  readonly warningsCount?: number;
  readonly usedRealProvider: boolean;
  readonly usedDummyKey: boolean;
  readonly apiKeyWasProvided: boolean;
  readonly notes?: string;
}): AiProviderExecutionLogEvent {
  return {
    eventId: randomUUID(),
    eventType: input.eventType,
    provider: input.provider,
    createdAt: new Date().toISOString(),
    operationKey: input.operationKey,
    modelAlias: input.modelAlias,
    modelKey: input.modelKey,
    ok: input.ok,
    errorCode: input.errorCode,
    outputPreview: input.outputPreview ? sanitizeProviderExecutionOutputPreview(input.outputPreview) : undefined,
    warningsCount: input.warningsCount ?? 0,
    usedRealProvider: input.usedRealProvider,
    usedDummyKey: input.usedDummyKey,
    apiKeyWasProvided: input.apiKeyWasProvided,
    apiKeyWasPersisted: false,
    touchedProduction: false,
    touchedDatabase: false,
    touchedSupabase: false,
    notes: input.notes ?? ""
  };
}
