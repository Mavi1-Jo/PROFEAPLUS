import { AiProviderAdapterErrorCode } from "./types";

export interface GeminiRealTransportInput {
  readonly apiKey: string;
  readonly modelKey: string;
  readonly promptText: string;
  readonly maxOutputTokens?: number;
}

export class GeminiTransportError extends Error {
  public readonly errorCode: AiProviderAdapterErrorCode;
  constructor(errorCode: AiProviderAdapterErrorCode, message: string) {
    super(message);
    this.name = "GeminiTransportError";
    this.errorCode = errorCode;
  }
}

export function classifyProviderError(error: unknown): AiProviderAdapterErrorCode {
  if (typeof error !== "object" || error === null) {
    return "sdk_error";
  }

  const err = error as Record<string, unknown>;
  const status = err.status || err.code;
  const msg = typeof err.message === "string" ? err.message.toLowerCase() : "";

  if (status === 401 || msg.includes("api key") || msg.includes("unauthenticated")) return "invalid_api_key";
  if (status === 403 || msg.includes("permission denied") || msg.includes("forbidden")) return "permission_denied";
  if (status === 429 || msg.includes("quota") || msg.includes("rate limit")) return "quota_exceeded";
  if (status === 404 || msg.includes("not found")) return "model_not_available";
  if (msg.includes("safety") || msg.includes("blocked")) return "safety_block";

  return "sdk_error";
}

export interface GeminiRealTransportOutput {
  readonly outputText: string;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
}

export interface GeminiRealTransport {
  generate(input: GeminiRealTransportInput): Promise<GeminiRealTransportOutput>;
}

export function createGeminiSdkTransport(): GeminiRealTransport {
  return {
    async generate(): Promise<GeminiRealTransportOutput> {
      throw new GeminiTransportError(
        "real_execution_blocked",
        "Direct SDK transport is retired. All real AI operations must execute through Provider Gateway (runAiGateway)."
      );
    }
  };
}
