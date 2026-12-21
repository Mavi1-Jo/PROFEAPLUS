/**
 * Gateway-only verification setup (owner decision: direct Gemini is development-only).
 *
 * Re-runs the existing test files with direct Gemini DISABLED, so every provider call must go
 * through the real Vercel AI Gateway transport code (allowlist, auth, response parsing).
 * Only the network edge is replaced: `fetch` to the Gateway endpoint is answered by the same
 * `@google/genai` mock each test file already defines, so assertions about token usage, metrics,
 * telemetry and error propagation exercise the Gateway path unchanged.
 *
 * ZERO real network calls. The credential below is a dummy value, not a secret.
 */
process.env.AI_DIRECT_GEMINI_FALLBACK = "false";
process.env.AI_GATEWAY_API_KEY = process.env.AI_GATEWAY_API_KEY || "test-dummy-gateway-credential";
delete process.env.VERCEL_AI_GATEWAY_BASE_URL;

const realFetch = globalThis.fetch;

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (!url.includes("ai-gateway.vercel.sh")) {
    return realFetch(input, init);
  }

  const payload = JSON.parse(String(init?.body ?? "{}")) as {
    model?: string;
    messages?: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>;
    temperature?: number;
    max_tokens?: number;
  };
  const system = payload.messages?.find((m) => m.role === "system")?.content as string | undefined;
  const userMessages = payload.messages?.filter((m) => m.role === "user") ?? [];
  const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  for (const message of userMessages) {
    if (typeof message.content === "string") {
      userParts.push({ text: message.content });
      continue;
    }
    for (const part of message.content) {
      if (part.type === "text" && part.text !== undefined) userParts.push({ text: part.text });
      if (part.type === "image_url" && part.image_url) {
        const match = /^data:([^;]+);base64,(.*)$/.exec(part.image_url.url);
        if (match) userParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      }
    }
  }

  // Resolved lazily so the per-file vi.mock("@google/genai") is the one that answers.
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: "dummy" });
  const result = await ai.models.generateContent({
    model: String(payload.model).replace(/^google\//, ""),
    contents: [{ role: "user", parts: userParts }],
    config: {
      ...(payload.temperature !== undefined ? { temperature: payload.temperature } : {}),
      ...(payload.max_tokens !== undefined ? { maxOutputTokens: payload.max_tokens } : {}),
      ...(system ? { systemInstruction: system } : {}),
    },
  });

  const usage = (result as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number; cachedContentTokenCount?: number; thoughtsTokenCount?: number; thinkingTokenCount?: number } }).usageMetadata;
  return new Response(
    JSON.stringify({
      model: payload.model,
      provider: "google",
      choices: [{ message: { content: result.text ?? "" } }],
      ...(usage
        ? {
            usage: {
              prompt_tokens: usage.promptTokenCount,
              completion_tokens: usage.candidatesTokenCount,
              total_tokens: usage.totalTokenCount,
              ...(typeof usage.cachedContentTokenCount === "number"
                ? { prompt_tokens_details: { cached_tokens: usage.cachedContentTokenCount } }
                : {}),
              ...(typeof (usage.thoughtsTokenCount ?? usage.thinkingTokenCount) === "number"
                ? { completion_tokens_details: { reasoning_tokens: usage.thoughtsTokenCount ?? usage.thinkingTokenCount } }
                : {}),
            },
          }
        : {}),
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}) as typeof fetch;
