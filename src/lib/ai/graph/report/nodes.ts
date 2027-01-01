import { z } from "zod";
import type { RunnableConfig } from "@langchain/core/runnables";
import { ReportStateAnnotation } from "./state";

import { runGuardedAiGateway as runAiGateway } from "@/lib/ai-orchestration/aulaguard";
import type { AiGatewayRequest, AiGatewayJsonSchema } from "@/lib/ai/provider-gateway";

export type ReportGatewayConfigurable = {
  userId: string;
  reportSafetyMetadata: NonNullable<AiGatewayRequest["safetyMetadata"]>;
};

function getGatewayConfig(config?: RunnableConfig): { userId: string; safetyMetadata: NonNullable<AiGatewayRequest["safetyMetadata"]> } {
  const configurable = config?.configurable as ReportGatewayConfigurable | undefined;

  if (!configurable?.userId || typeof configurable.userId !== "string" || configurable.userId.trim() === "") {
    throw new Error("Missing or invalid userId in RunnableConfig");
  }

  const safety = configurable.reportSafetyMetadata;
  if (!safety) {
    throw new Error("Missing reportSafetyMetadata in RunnableConfig");
  }

  if (!safety.safeContextApplied || !safety.dataSafetyCheckApplied || !safety.teacherReviewRequired) {
    throw new Error("Missing required safety flags in reportSafetyMetadata");
  }

  if (safety.blockedBeforeProvider === true) {
    throw new Error("Execution blocked before provider due to safety checks");
  }

  return { userId: configurable.userId, safetyMetadata: safety };
}

function parseStructuredResponse<T>(text: string, schema: z.ZodType<T>): T {
  return schema.parse(JSON.parse(text));
}

// El informe habla de estudiantes reales: nada que el docente no haya entregado.
export const FACTS_RULE = `REGLA DE VERACIDAD (prevalece sobre las demás): afirma solo hechos presentes en los datos del contexto o en las instrucciones del profesor. No inventes ni supongas actitudes, participación, compromiso, dedicación, apoyo de la familia, avances, logros, dificultades, evaluaciones ni notas, ni califiques cómo se hizo un trabajo. Pedir un texto más largo o más cálido no autoriza a añadir hechos: la calidez va en el tono y en las sugerencias. Con pocos datos, escribe un informe breve y deja espacios para completar, como [fortaleza observada].`;

const reportGatewaySchema: AiGatewayJsonSchema = {
  type: "OBJECT",
  properties: {
    body: { type: "STRING", description: "El texto completo del informe pedagógico (2-4 párrafos, sin encabezados)" }
  },
  required: ["body"]
};

export const reportSchema = z.object({
  body: z.string().describe("El texto completo del informe pedagógico (2-4 párrafos, sin encabezados)")
});

const reviewGatewaySchema: AiGatewayJsonSchema = {
  type: "OBJECT",
  properties: {
    status: { type: "STRING", description: "BIEN si el informe es profesional, coherente y alineado con el tipo solicitado. MAL si tiene problemas de tono, contenido genérico, o no se ajusta al contexto." },
    feedback: { type: "STRING", description: "Explicación detallada de los problemas encontrados (si MAL) o confirmación de calidad (si BIEN)." }
  },
  required: ["status", "feedback"]
};

const reviewSchema = z.object({
  status: z.enum(["BIEN", "MAL"]).describe("BIEN si el informe es profesional, coherente y alineado con el tipo solicitado. MAL si tiene problemas de tono, contenido genérico, o no se ajusta al contexto."),
  feedback: z.string().describe("Explicación detallada de los problemas encontrados (si MAL) o confirmación de calidad (si BIEN).")
});

// ---------------------------------------------------------------------------
// 1. REDACTOR INICIAL
// ---------------------------------------------------------------------------
export async function redactorNode(state: typeof ReportStateAnnotation.State, config?: RunnableConfig) {
  const gatewayConfig = getGatewayConfig(config);

  const prompt = `Eres un asistente experto en redacción educativa chilena. Tu tarea es redactar un informe pedagógico para un profesor y devolverlo en formato estructurado.

REDACTA UN INFORME PEDAGÓGICO ESTRUCTURADO

TIPO DE INFORME: ${state.docTypeLabel}

${state.styleInstructions}

DATOS DEL CONTEXTO:
- Curso: ${state.courseName} (${state.courseLevel})
${state.studentInfo}
- Instrucciones adicionales del profesor: ${state.context || "Ninguna."}

REGLAS DE CONTENIDO:
1. Redacta en español profesional neutro profesional.
2. El informe debe sonar natural y escrito por un humano.
3. NO uses encabezados tipo "Informe de..." al inicio del campo 'body'.
4. Usa párrafos fluidos, no listas.
5. Extensión: 2-4 párrafos.
6. Si hay datos del alumno, personaliza el informe. Si no hay alumno específico, genera un informe de curso general.
7. Termina con una nota positiva o una sugerencia constructiva.

${FACTS_RULE}`;

  const response = await runAiGateway({
    operation: "report_generate",
    userId: gatewayConfig.userId,
    safetyMetadata: gatewayConfig.safetyMetadata,
    model: "gemini-3.7-flash",
    temperature: 0.7,
    prompt: prompt,
    responseSchema: reportGatewaySchema
  });

  const draft = parseStructuredResponse(response.text || "", reportSchema);

  return { draftReport: draft };
}

// ---------------------------------------------------------------------------
// 2. REVISOR
// ---------------------------------------------------------------------------
export async function reviewerNode(state: typeof ReportStateAnnotation.State, config?: RunnableConfig) {
  const gatewayConfig = getGatewayConfig(config);

  const prompt = `Eres un Jefe de UTP experimentado en el sistema educativo. Tu rol es auditar borradores de informes pedagógicos antes de entregarlos al profesor.

TIPO DE INFORME SOLICITADO: ${state.docTypeLabel}
CURSO: ${state.courseName} (${state.courseLevel})
${state.studentInfo}
INSTRUCCIONES DEL PROFESOR: ${state.context || "Ninguna."}

BORRADOR DEL INFORME:
"""
${state.draftReport?.body || ""}
"""

INSTRUCCIONES DE REVISIÓN:
1. Verifica que el tono sea profesional, cálido y empático — propio de un profesor.
2. Verifica que el contenido se alinee con el tipo de informe solicitado (${state.docTypeLabel}).
3. Si hay datos del alumno, verifica que estén integrados naturalmente en el texto.
4. Evalúa si el informe suena genérico o si es personalizado y específico.
5. Verifica que no haya encabezados tipo "Informe de..." al inicio.
6. Si detectas contenido genérico, tono inadecuado, o desalineación con el contexto, márcalo como MAL.
7. Si el informe afirma algo que no está en los datos ni en las instrucciones, márcalo como MAL. La brevedad y los espacios entre corchetes por falta de datos no son un problema.

${FACTS_RULE}

RESPONDE EXCLUSIVAMENTE con un JSON con estos dos campos:
- "status": "BIEN" o "MAL"
- "feedback": tu explicación detallada`;

  const response = await runAiGateway({
    operation: "report_generate",
    userId: gatewayConfig.userId,
    safetyMetadata: gatewayConfig.safetyMetadata,
    model: "gemini-3.7-flash",
    temperature: 0.7,
    prompt: prompt,
    responseSchema: reviewGatewaySchema
  });

  const review = parseStructuredResponse(response.text || "", reviewSchema);

  return {
    revisorStatus: review.status,
    revisorFeedback: review.feedback
  };
}

// ---------------------------------------------------------------------------
// 3. CORRECTOR
// ---------------------------------------------------------------------------
export async function correctorNode(state: typeof ReportStateAnnotation.State, config?: RunnableConfig) {
  const gatewayConfig = getGatewayConfig(config);

  const isHuman = !!state.humanFeedback;
  const feedbackToApply = isHuman ? state.humanFeedback : state.revisorFeedback;
  const feedbackOrigin = isHuman ? "el profesor (feedback humano)" : "el revisor automático";

  const prompt = `Eres el Agente Corrector de informes pedagógicos chilenos. Tu tarea es corregir un borrador de informe aplicando fielmente el feedback recibido.

TIPO DE INFORME: ${state.docTypeLabel}
CURSO: ${state.courseName} (${state.courseLevel})
${state.studentInfo}

BORRADOR ACTUAL:
"""
${state.draftReport?.body || ""}
"""

FEEDBACK DE CORRECCIÓN (proveniente de ${feedbackOrigin}):
"${feedbackToApply}"

INSTRUCCIONES:
1. Aplica TODOS los cambios solicitados en el feedback de forma fiel y completa.
2. Mantén el tono profesional, cálido y empático.
3. Usa párrafos fluidos, no listas. NO uses encabezados al inicio.
4. Extensión: 2-4 párrafos.
5. No ignores ningún punto del feedback.

${FACTS_RULE}`;

  const response = await runAiGateway({
    operation: "report_generate",
    userId: gatewayConfig.userId,
    safetyMetadata: gatewayConfig.safetyMetadata,
    model: "gemini-3.7-flash",
    temperature: 0.7,
    prompt: prompt,
    responseSchema: reportGatewaySchema
  });

  const fixedDraft = parseStructuredResponse(response.text || "", reportSchema);

  return {
    draftReport: fixedDraft,
    revisorStatus: null,
    humanFeedback: "",
    iterationCount: isHuman ? 1 : (state.iterationCount ?? 0) + 1,
  };
}

// ---------------------------------------------------------------------------
// 4. MAESTRO FINAL
// ---------------------------------------------------------------------------
export async function finalMasterNode(state: typeof ReportStateAnnotation.State, config?: RunnableConfig) {
  const gatewayConfig = getGatewayConfig(config);

  const prompt = `Eres el Revisor Maestro de informes pedagógicos chilenos. Tu único trabajo es pulir la redacción final de un informe ya aprobado.

BORRADOR FINAL APROBADO:
"""
${state.draftReport?.body || ""}
"""

INSTRUCCIONES:
1. NO alteres el contenido ni las ideas fundamentales del informe.
2. Mejora la fluidez, coherencia y naturalidad de la prosa.
3. Asegúrate de que suene escrito por un profesor humano, no por una IA.
4. El tono debe ser cálido, profesional y empático.
5. Termina con una nota positiva o sugerencia constructiva.
6. NO agregues encabezados tipo "Informe de..." al inicio.
7. No agregues afirmaciones nuevas y conserva los espacios entre corchetes.`;

  const response = await runAiGateway({
    operation: "report_generate",
    userId: gatewayConfig.userId,
    safetyMetadata: gatewayConfig.safetyMetadata,
    model: "gemini-3.7-flash",
    temperature: 0.7,
    prompt: prompt,
    responseSchema: reportGatewaySchema
  });

  const finalDraft = parseStructuredResponse(response.text || "", reportSchema);

  return { draftReport: finalDraft };
}
