export interface GeminiRealTransportInput {
  readonly apiKey: string;
  readonly modelKey: string;
  readonly promptText: string;
  readonly maxOutputTokens?: number;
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

        return {
          outputText: response.text || "",
          inputTokens: response.usageMetadata?.promptTokenCount,
          outputTokens: response.usageMetadata?.candidatesTokenCount
        };
      } catch (_error: unknown) {
        // Do not throw the original error as it might contain the API key in the message/stack
        throw new Error("Adapter execution failed during real transport call. Check configuration.");
      }
    }
  };
}
