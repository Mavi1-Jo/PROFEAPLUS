/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * M07 Monthly Planning Dedicated AI Provider Mock
 * Intercepts HTTP fetch calls to Google Generative Language API (generativelanguage.googleapis.com)
 * at the globalThis.fetch boundary inside the Next.js process.
 * Provides deterministic simulation of Gemini generation for Monthly Planning state transitions:
 * - monthly_planning.analyze_document
 * - monthly_planning.generate_materials
 * - monthly_planning.adjust_material
 *
 * Strictly confined to the Google AI provider boundary.
 * Does not intercept, rewrite, or inspect Supabase, Auth, Database, or any non-AI infrastructure.
 * Does not patch or tamper with Array/Object/String global prototypes or internal product policy.
 */

const os = require("node:os");
const path = require("node:path");

const TEMP_DIR = process.env.TEMP || os.tmpdir();
const EVENT_LOG_PATH = path.join(TEMP_DIR, "m07-provider-mock-events.jsonl");

async function getSha256(str) {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(str || "").digest("hex");
}

async function appendEventLog(data) {
  try {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(EVENT_LOG_PATH, JSON.stringify(data) + "\n", "utf8");
  } catch {}
}

const origFetch = globalThis.fetch;

async function handleMonthlyPlanningMockFetch(urlStr, init) {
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

  const bodyLower = bodyStr.toLowerCase();
  const nowIso = new Date().toISOString();
  let mockPayload;
  let operationType = "unknown";

  // 1. Generate Week Materials
  if (
    bodyLower.includes("genera un paquete de material") ||
    bodyLower.includes("materiales a generar") ||
    bodyLower.includes("instrucciones por material") ||
    bodyLower.includes("generate_materials") ||
    bodyLower.includes("plan_de_clase") ||
    bodyLower.includes("lista_de_cotejo")
  ) {
    operationType = "monthly_planning.generate_materials";
    mockPayload = {
      materials: [
        {
          material_type: "week_plan",
          title: "Plan de Clase Semanal - Semana 1",
          content_text:
            "Plan de clase para revisión docente obligatoria:\nObjetivo de aprendizaje: Introducción a los números enteros.\nInicio (15 min): Pregunta motivadora y contextualización.\nDesarrollo (60 min): Actividad guiada y modelamiento conceptual en la recta numérica.\nCierre (15 min): Evaluación formativa con ticket de salida individual sujeto a revisión docente.",
        },
        {
          material_type: "guide",
          title: "Guía del Docente - Semana 1",
          content_text:
            "Guía del docente para revisión pedagógica:\nObjetivo de aprendizaje: Orientaciones metodológicas para enseñar números negativos usando representaciones visuales.\nActividad práctica: Resolución colaborativa de problemas con evaluación formativa y retroalimentación del docente.",
        },
        {
          material_type: "test",
          title: "Evaluación Formativa - Semana 1",
          content_text:
            "Evaluación formativa para el docente:\nObjetivo: Medir comprensión de números enteros.\n1. Ubica -4 y 3 en la recta numérica.\n2. Ordena de menor a mayor los siguientes enteros: -7, 0, 5, -2.\n3. Actividad de aplicación práctica sujeta a revisión docente.",
        },
        {
          material_type: "teacher_checklist",
          title: "Lista de Cotejo Docente - Semana 1",
          content_text:
            "Lista de cotejo docente para revisión de aprendizaje:\nObjetivo de aprendizaje evaluado en la clase.\nIndicador 1: Identifica enteros positivos y negativos.\nIndicador 2: Representa en la recta numérica.\nIndicador 3: Actividad participativa con revisión del docente.",
        },
      ],
    };
  }
  // 2. Adjust Material
  else if (
    bodyLower.includes("ajustar un material pedagógico") ||
    bodyLower.includes("instrucción del docente para el ajuste") ||
    bodyLower.includes("material original (tipo:") ||
    bodyLower.includes("adjust_material") ||
    bodyLower.includes("versión ajustada")
  ) {
    operationType = "monthly_planning.adjust_material";
    mockPayload = {
      title: "Plan de Clase Semanal - Semana 1 (Versión Ajustada)",
      content_text:
        "Versión ajustada del plan de clase sujeta a revisión docente:\nObjetivo de aprendizaje adaptado: Incluye actividades diferenciadas para estudiantes con distintos ritmos de aprendizaje, incorporando trabajo con material concreto, evaluación formativa y reflexión guiada por el docente.",
    };
  }
  // 3. Analyze Document / Weekly Map Proposal
  else if (
    bodyLower.includes("proponer un mapa") ||
    bodyLower.includes("mapa mensual") ||
    bodyLower.includes("analyze_document") ||
    bodyLower.includes("semanas de clases") ||
    bodyLower.includes("proposed_objectives")
  ) {
    operationType = "monthly_planning.analyze_document";
    mockPayload = {
      weeks: [
        {
          week_number: 1,
          week_label: "Semana 1: Introducción a Números Enteros",
          proposed_objectives: "Objetivo de aprendizaje: Comprender la noción de números enteros y su aplicación cotidiana bajo orientación y revisión docente.",
          proposed_content: "Concepto de números positivos, negativos y el cero en la recta numérica con revisión docente.",
          proposed_activities: "Actividades prácticas con termómetros, altitudes y saldos bancarios guiadas por el docente con evaluación formativa.",
        },
        {
          week_number: 2,
          week_label: "Semana 2: Suma y Resta de Números Enteros",
          proposed_objectives: "Objetivo de aprendizaje: Aplicar la adición y sustracción de números enteros en resolución de problemas con apoyo docente.",
          proposed_content: "Reglas de signos para suma y resta de números enteros con revisión docente.",
          proposed_activities: "Actividades de resolución de ejercicios guiados y problemas en parejas con retroalimentación docente.",
        },
        {
          week_number: 3,
          week_label: "Semana 3: Multiplicación y División de Enteros",
          proposed_objectives: "Objetivo de aprendizaje: Resolver multiplicaciones y divisiones con números enteros justificando el procedimiento ante el docente.",
          proposed_content: "Regla de los signos en multiplicación y división con revisión docente.",
          proposed_activities: "Actividades de guía de trabajo contextualizada y desafíos matemáticos con revisión docente.",
        },
        {
          week_number: 4,
          week_label: "Semana 4: Evaluación y Cierre de Unidad",
          proposed_objectives: "Objetivo de aprendizaje: Sintetizar los aprendizajes de números enteros y evaluar formativamente el avance junto al docente.",
          proposed_content: "Repaso general y síntesis integrada para evaluación docente.",
          proposed_activities: "Actividades de evaluación formativa y retroalimentación colectiva guiada por el docente.",
        },
      ],
    };
  } else {
    // Fail-closed for unknown Google AI provider request
    const unhandledError = `[M07_PROVIDER_MOCK_UNMATCHED] Unmatched provider request in Monthly Planning mock: ${bodyStr.slice(0, 200)}`;
    await appendEventLog({
      timestamp: nowIso,
      event_type: "UNMATCHED_PROVIDER_REQUEST",
      error: unhandledError,
    });
    throw new Error(unhandledError);
  }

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
      promptTokenCount: 150,
      candidatesTokenCount: 300,
      totalTokenCount: 450,
    },
  };

  // La IA de producción pasa por el Gateway de Vercel (formato chat/completions); la ruta
  // directa a Google ya no está permitida. Mismo contenido, distinto envoltorio.
  const isGatewayRequest = urlStr.includes("/chat/completions");
  let payloadBody = providerResponseBody;
  if (isGatewayRequest) {
    let requestedModel = "mock-model";
    try {
      requestedModel = JSON.parse(bodyStr).model || requestedModel;
    } catch {}
    payloadBody = {
      model: requestedModel,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: responseJsonText } }],
      usage: { prompt_tokens: 150, completion_tokens: 300, total_tokens: 450 },
    };
  }
  const responseString = JSON.stringify(payloadBody);

  await appendEventLog({
    timestamp: nowIso,
    event_type: "M07_PROVIDER_FETCH_INTERCEPTED",
    operation: operationType,
    request_sha256: await getSha256(bodyStr),
    response_sha256: await getSha256(responseString),
  });

  // Handle SSE streaming endpoint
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

globalThis.fetch = async function m07MockedFetch(input, init) {
  const urlStr =
    typeof input === "string" ? input : input instanceof URL ? input.toString() : input?.url || "";

  // Gateway de IA simulado (dirección local falsa configurada por la prueba)
  if (urlStr.includes("m07-gateway.invalid") && urlStr.includes("/chat/completions")) {
    return handleMonthlyPlanningMockFetch(urlStr, init);
  }

  // Strictly intercept Google Generative Language API
  if (
    urlStr.includes("generativelanguage.googleapis.com") &&
    (urlStr.includes("generateContent") || urlStr.includes("streamGenerateContent"))
  ) {
    return handleMonthlyPlanningMockFetch(urlStr, init);
  }

  // All other traffic passes through unmodified
  return origFetch.call(this, input, init);
};

module.exports = {
  handleMonthlyPlanningMockFetch,
};
