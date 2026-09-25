import { AiSafeContextContract, AiOperationRequest } from "./types";
import { isAiOperationKey, isSensitiveAiOperation } from "./operation-keys";

export class AiOrchestrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOrchestrationError";
  }
}

export class AiOperationContractError extends AiOrchestrationError {
  constructor(message: string) {
    super(message);
    this.name = "AiOperationContractError";
  }
}

export class AiSafeContextContractError extends AiOrchestrationError {
  constructor(message: string) {
    super(message);
    this.name = "AiSafeContextContractError";
  }
}

export class AiOperationNotImplementedError extends AiOrchestrationError {
  constructor(message: string) {
    super(message);
    this.name = "AiOperationNotImplementedError";
  }
}

const PROHIBITED_KEYS = [
  "studentId",
  "studentIds",
  "rut",
  "email",
  "phone",
  "guardianEmail",
  "guardianPhone",
  "diagnosis",
  "diagnostico",
  "medical",
  "health",
  "judicial",
  "familyPrivate",
  "teacherDisplayName",
  "rawPrompt",
  "rawText",
  "baseDocumentRaw",
  "studentNotes",
];

export function checkProhibitedKeys(obj: unknown, prefix = ""): string | null {
  if (!obj || typeof obj !== "object") return null;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const result = checkProhibitedKeys(obj[i], `${prefix}[${i}]`);
      if (result) return result;
    }
    return null;
  }
  for (const [key, value] of Object.entries(obj)) {
    if (PROHIBITED_KEYS.includes(key)) {
      return `${prefix ? prefix + "." : ""}${key}`;
    }
    const result = checkProhibitedKeys(value, `${prefix ? prefix + "." : ""}${key}`);
    if (result) return result;
  }
  return null;
}

export function assertAiSafeContextContract(
  safeContext: unknown
): asserts safeContext is AiSafeContextContract {
  if (!safeContext || typeof safeContext !== "object") {
    throw new AiSafeContextContractError("Invalid safe context contract.");
  }
  const ctx = safeContext as Record<string, unknown>;
  
  if (ctx.kind !== "ai_safe_context") {
    throw new AiSafeContextContractError("Invalid safe context contract.");
  }
  
  if (ctx.teacherReviewRequired !== true) {
    throw new AiSafeContextContractError("teacherReviewRequired must be true.");
  }
  
  if (typeof ctx.summary !== "string" || ctx.summary.trim() === "") {
    throw new AiSafeContextContractError("Invalid safe context contract.");
  }

  if (ctx.structuredContext !== undefined) {
    const prohibitedKey = checkProhibitedKeys(ctx.structuredContext);
    if (prohibitedKey) {
      throw new AiSafeContextContractError(`Invalid safe context contract.`);
    }
  }
}

export function assertAiOperationRequest<TOutput = unknown>(
  request: unknown
): asserts request is AiOperationRequest<TOutput> {
  if (!request || typeof request !== "object") {
    throw new AiOperationContractError("Invalid request object.");
  }
  
  const req = request as Record<string, unknown>;
  
  if (typeof req.operationKey !== "string" || !isAiOperationKey(req.operationKey)) {
    throw new AiOperationContractError("Invalid AI operation key.");
  }

  const isSensitive = isSensitiveAiOperation(req.operationKey as string);
  if (isSensitive) {
    if (req.teacherReviewRequired !== true) {
      throw new AiOperationContractError("teacherReviewRequired must be true.");
    }
    if (!req.safeContext) {
      throw new AiSafeContextContractError(
        `Safe context is required for sensitive operation: ${String(req.operationKey)}`
      );
    }
    assertAiSafeContextContract(req.safeContext);
  } else {
    if (req.safeContext !== undefined && req.safeContext !== null) {
      assertAiSafeContextContract(req.safeContext);
    }
  }
  
  if (req.metadata) {
    const meta = req.metadata as Record<string, unknown>;
    const prohibitedMetaKeys = [
      "studentName",
      "teacherName",
      "guardianName",
      "email",
      "phone",
      "rut",
      "rawPrompt",
      "documentText"
    ];
    for (const key of prohibitedMetaKeys) {
      if (key in meta) {
        throw new AiOperationContractError("Invalid metadata.");
      }
    }
  }
}
