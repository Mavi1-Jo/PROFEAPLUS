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
    async generate(input: GeminiRealTransportInput): Promise<GeminiRealTransportOutput> {
      try {
        const { GoogleGenAI } = await import("@google/genai");
        const ai = new GoogleGenAI({ apiKey: input.apiKey });
        
        // Strip the google_gemini. prefix if present to pass only the model name to SDK
        const actualModelKey = input.modelKey.startsWith("google_gemini.") 
          ? input.modelKey.replace("google_gemini.", "")
          : input.modelKey;

        const response = await ai.models.generateContent({
          model: actualModelKey,
          contents: input.promptText,
          config: {
            maxOutputTokens: input.maxOutputTokens
          }
        });

        if (!response.text || response.text.trim() === "") {
          throw new GeminiTransportError("empty_response", "Generated response was empty.");
        }

        return {
          outputText: response.text,
          inputTokens: response.usageMetadata?.promptTokenCount,
          outputTokens: response.usageMetadata?.candidatesTokenCount
        };
      } catch (_error: unknown) {
        if (_error instanceof GeminiTransportError) {
          throw _error;
        }
        const safeCode = classifyProviderError(_error);
        throw new GeminiTransportError(safeCode, "Adapter execution failed during real transport call. Check configuration.");
      }
    }
  };
}
