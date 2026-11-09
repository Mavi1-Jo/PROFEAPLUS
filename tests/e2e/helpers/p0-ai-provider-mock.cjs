/**
 * P0 Product Closure Dedicated AI Provider Mock
 * Intercepts HTTP fetch calls to Google Generative Language API (generativelanguage.googleapis.com)
 * at the globalThis.fetch boundary inside the Next.js server process.
 * Provides deterministic simulation of Gemini generation for Messages:
 * - messages.generate
 *
 * Strictly confined to the Google AI provider boundary.
 * Does not intercept, rewrite, or inspect Supabase, Auth, Database, or any non-AI infrastructure.
 */

const origFetch = globalThis.fetch;

async function handleP0MockFetch(urlStr, init) {
  let bodyStr = "";
  if (init && init.body) {
    if (typeof init.body === "string") {
      bodyStr = init.body;
    } else if (Buffer.isBuffer(init.body)) {
      bodyStr = init.body.toString("utf8");
    } else {
      try {
        bodyStr = String(init.body);
      } catch {
        bodyStr = "";
      }
    }
  }

  const mockPayload = {
    subject: "Felicitaciones por rendimiento académico",
    body: "Estimada Marta: Le informamos con alegría sobre el excelente desempeño y compromiso de Lucas en clases.",
    call_to_action: "Agradecemos su constante apoyo desde el hogar.",
  };

  const responseJsonText = JSON.stringify(mockPayload);
  const providerResponseBody = {
    candidates: [
      {
        content: {
          parts: [{ text: responseJsonText }],
          role: "model",
        },
        finishReason: "STOP",
        index: 0,
      },
    ],
    usageMetadata: {
      promptTokenCount: 120,
      candidatesTokenCount: 80,
      totalTokenCount: 200,
    },
  };

  const responseString = JSON.stringify(providerResponseBody);

  if (urlStr.includes("streamGenerateContent")) {
    const ssePayload = `data: ${responseString}\n\ndata: [DONE]\n\n`;
    return new Response(ssePayload, {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache",
      },
    });
  }

  return new Response(responseString, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
}

globalThis.fetch = async function p0MockedFetch(input, init) {
  const urlStr =
    typeof input === "string" ? input : input instanceof URL ? input.toString() : input?.url || "";

  if (
    urlStr.includes("generativelanguage.googleapis.com") &&
    (urlStr.includes("generateContent") || urlStr.includes("streamGenerateContent"))
  ) {
    return handleP0MockFetch(urlStr, init);
  }

  return origFetch.call(this, input, init);
};

module.exports = {
  handleP0MockFetch,
};
