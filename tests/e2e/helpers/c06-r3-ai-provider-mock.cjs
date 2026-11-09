/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * C06-R3 Specification 220 & 221C-R2 Test-Only Real AI Provider Fetch Interceptor Mock
 * Active only when C06_R3_TEST_AI_MOCK=true
 * Never modifies production code (src/).
 * Intercepts HTTP fetch calls to generativelanguage.googleapis.com at globalThis.fetch boundary.
 * Prevents any outgoing connection to Google AI APIs.
 * Logs TEST_AI_PROVIDER_FETCH_INTERCEPTED ONLY to ai-provider-events-220.jsonl when active window is OPEN.
 * Does NOT write any false events to network-events-220.jsonl.
 * Does NOT export any event writer functions (module.exports = {}).
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("node:os");

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const EVIDENCE_DIR = process.env.C06_R3_EVIDENCE_DIR || path.join(TEMP_DIR, "profea-c06-r3-221c-r2-final");
const providerLogPath = path.join(EVIDENCE_DIR, "ai-provider-events-220.jsonl");
const providerWindowPath = path.join(EVIDENCE_DIR, "active-provider-window-220.json");

function sha256(str) {
  return crypto.createHash("sha256").update(str || "").digest("hex");
}

function getActiveProviderWindow() {
  try {
    if (fs.existsSync(providerWindowPath)) {
      const data = JSON.parse(fs.readFileSync(providerWindowPath, "utf8"));
      if (data && (data.status === "OPEN" || data.status === "CLOSED")) {
        return data;
      }
    }
  } catch {}
  return null;
}

if (process.env.C06_R3_TEST_AI_MOCK !== "true") {
  module.exports = {};
  return;
}

// ---------------------------------------------------------------------------
// HTTP FETCH BOUNDARY INTERCEPTOR (globalThis.fetch)
// ---------------------------------------------------------------------------
const origFetch = globalThis.fetch;

async function handleProviderMockFetch(urlStr, init) {
  if (!fs.existsSync(EVIDENCE_DIR)) fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  let bodyStr = "";
  if (init && init.body) {
    if (typeof init.body === "string") {
      bodyStr = init.body;
    } else if (Buffer.isBuffer(init.body)) {
      bodyStr = init.body.toString("utf8");
    } else {
      try { bodyStr = String(init.body); } catch {}
    }
  }

  const nowIso = new Date().toISOString();
  const win = getActiveProviderWindow();

  if (!win) {
    const errorEvent = {
      timestamp: nowIso,
      event_type: "TEST_AI_MOCK_UNEXPECTED_INTERCEPT_ERROR",
      source: "GLOBAL_FETCH_PROVIDER_MOCK",
      error: "Intercepted provider request without active provider window",
      event_timestamp: nowIso,
    };
    fs.appendFileSync(providerLogPath, JSON.stringify(errorEvent) + "\n", "utf8");
    throw new Error("[PROVIDER_MOCK_FALSE_INTERCEPT] Intercepted provider fetch without active provider window!");
  }

  const winOpen = new Date(win.window_opened_at || 0).getTime();
  const winClose = new Date(win.window_closed_at || Date.now() + 100000).getTime();
  const nowTime = new Date(nowIso).getTime();

  if (nowTime < winOpen || nowTime > winClose) {
    const errorEvent = {
      timestamp: nowIso,
      event_type: "TEST_AI_MOCK_WINDOW_EXPIRED_ERROR",
      source: "GLOBAL_FETCH_PROVIDER_MOCK",
      error: "Intercepted request timestamp outside provider window boundaries",
      event_timestamp: nowIso,
    };
    fs.appendFileSync(providerLogPath, JSON.stringify(errorEvent) + "\n", "utf8");
    throw new Error("[PROVIDER_MOCK_EXPIRED_WINDOW] Intercepted provider fetch outside window bounds!");
  }

  // Determine simulated response content
  let mockJsonText;
  if (bodyStr.includes("auditar borradores") || bodyStr.includes("INSTRUCCIONES DE REVISIÓN")) {
    mockJsonText = JSON.stringify({
      status: "BIEN",
      feedback: "Evaluación correcta y alineada con la rúbrica.",
    });
  } else {
    mockJsonText = JSON.stringify({
      suggested_grade: "6.5",
      justification: "El alumno demuestra excelente comprensión pedagógica.",
      strengths: ["Fortaleza 1: Dominio conceptual", "Fortaleza 2: Claridad de redacción"],
      improvements: ["Mejora 1: Profundizar ejemplos", "Mejora 2: Revisar sintaxis"],
      feedback_for_student: "¡Excelente trabajo! Sigue así.",
    });
  }

  // Construct Gemini REST API compatible response body
  const geminiApiResponse = {
    candidates: [
      {
        content: {
          parts: [{ text: mockJsonText }],
          role: "model",
        },
        finishReason: "STOP",
        avgLogprobs: 0,
      },
    ],
    usageMetadata: {
      promptTokenCount: 120,
      candidatesTokenCount: 65,
      totalTokenCount: 185,
    },
  };

  const respJsonStr = JSON.stringify(geminiApiResponse);

  // Log correlated provider event EXCLUSIVELY to ai-provider-events-220.jsonl
  const providerEvent = {
    timestamp: nowIso,
    event_type: "TEST_AI_PROVIDER_FETCH_INTERCEPTED",
    source: "GLOBAL_FETCH_PROVIDER_MOCK",
    owner_flow_id: win.owner_flow_id || null,
    scenario_id: win.scenario_id || "OWNER_GRADING",
    action_sha256: win.action_sha256 || null,
    nonce_sha256: win.nonce_sha256 || null,
    call_id: "call-" + crypto.randomBytes(4).toString("hex"),
    operation: "grading_feedback",
    request_hash: sha256(bodyStr),
    response_hash: sha256(mockJsonText),
    event_timestamp: nowIso,
  };
  fs.appendFileSync(providerLogPath, JSON.stringify(providerEvent) + "\n", "utf8");

  // Return standard fetch Response object
  return new Response(respJsonStr, {
    status: 200,
    statusText: "OK",
    headers: {
      "Content-Type": "application/json",
    },
  });
}

globalThis.fetch = async function (input, init) {
  if (process.env.C06_R3_TEST_AI_MOCK === "true") {
    let urlStr = "";
    if (typeof input === "string") {
      urlStr = input;
    } else if (input && typeof input === "object" && input.url) {
      urlStr = String(input.url);
    }
    if (
      urlStr.includes("generativelanguage.googleapis.com") &&
      (urlStr.includes("generateContent") || urlStr.includes("streamGenerateContent"))
    ) {
      return handleProviderMockFetch(urlStr, init);
    }
  }
  return origFetch.apply(this, arguments);
};

// DO NOT export event writers
module.exports = {};
