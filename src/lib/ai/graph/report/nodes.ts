import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";
import { ReportStateAnnotation } from "./state";
import { GEMINI_REPORT_MODEL } from "@/lib/ai/models";

// Validación de API Key
if (!process.env.GEMINI_API_KEY) {
  console.warn("[AI_CONFIG_WARNING] GEMINI_API_KEY is not set. Reports will fail.");
}

// Modelos a utilizar
const liteModel = new ChatGoogleGenerativeAI({
  model: GEMINI_REPORT_MODEL,
  temperature: 0.7,
  apiKey: process.env.GEMINI_API_KEY,
});

const flashModel = new ChatGoogleGenerativeAI({
  model: GEMINI_REPORT_MODEL,
  temperature: 0.7,
  apiKey: process.env.GEMINI_API_KEY,
});

// Zod schema para forzar estructura del output
export const reportSchema = z.object({
  body: z.string().describe("El texto completo del informe pedagógico (2-4 párrafos, sin encabezados)")
});

const structuredLiteModel = liteModel.withStructuredOutput(reportSchema, {
  name: "report_result"
});

const structuredFlashModel = flashModel.withStructuredOutput(reportSchema, {
  name: "report_result"
});

// ---------------------------------------------------------------------------
// 1. REDACTOR INICIAL
// Prompt basado en: PROFEAPLUS prompts/v1/report.json (system_instructions + prompt_template)
// ---------------------------------------------------------------------------
export async function redactorNode(state: typeof ReportStateAnnotation.State) {
  const prompt = `Eres un asistente experto en redacción educativa chilena. Tu tarea es redactar un informe pedagógico para un profesor y devolverlo en formato estructurado.

REDACTA UN INFORME PEDAGÓGICO ESTRUCTURADO

TIPO DE INFORME: ${state.docTypeLabel}

${state.styleInstructions}

DATOS DEL CONTEXTO:
- Curso: ${state.courseName} (${state.courseLevel})
${state.studentInfo}
- Instrucciones adicionales del profesor: ${state.context || "Ninguna."}

REGLAS DE CONTENIDO:
1. Redacta en español chileno profesional.
2. El informe debe sonar natural y escrito por un humano.
3. NO uses encabezados tipo "Informe de..." al inicio del campo 'body'.
4. Usa párrafos fluidos, no listas.
5. Extensión: 2-4 párrafos.
6. Si hay datos del alumno, personaliza el informe. Si no hay alumno específico, genera un informe de curso general.
7. Termina con una nota positiva o una sugerencia constructiva.`;

  const draft = await structuredLiteModel.invoke(prompt);

  return { draftReport: draft };
}

// ---------------------------------------------------------------------------
// 2. REVISOR
// ---------------------------------------------------------------------------
const reviewSchema = z.object({
  status: z.enum(["BIEN", "MAL"]).describe("BIEN si el informe es profesional, coherente y alineado con el tipo solicitado. MAL si tiene problemas de tono, contenido genérico, o no se ajusta al contexto."),
  feedback: z.string().describe("Explicación detallada de los problemas encontrados (si MAL) o confirmación de calidad (si BIEN).")
});

export async function reviewerNode(state: typeof ReportStateAnnotation.State) {
  const prompt = `Eres un Jefe de UTP experimentado en el sistema educativo chileno. Tu rol es auditar borradores de informes pedagógicos antes de entregarlos al profesor.

TIPO DE INFORME SOLICITADO: ${state.docTypeLabel}
CURSO: ${state.courseName} (${state.courseLevel})
${state.studentInfo}
INSTRUCCIONES DEL PROFESOR: ${state.context || "Ninguna."}

BORRADOR DEL INFORME:
"""
${state.draftReport?.body || ""}
"""

INSTRUCCIONES DE REVISIÓN:
1. Verifica que el tono sea profesional, cálido y empático — propio de un profesor chileno.
2. Verifica que el contenido se alinee con el tipo de informe solicitado (${state.docTypeLabel}).
3. Si hay datos del alumno, verifica que estén integrados naturalmente en el texto.
4. Evalúa si el informe suena genérico o si es personalizado y específico.
5. Verifica que no haya encabezados tipo "Informe de..." al inicio.
6. Si detectas contenido genérico, tono inadecuado, o desalineación con el contexto, márcalo como MAL.

RESPONDE EXCLUSIVAMENTE con un JSON con estos dos campos:
- "status": "BIEN" o "MAL"
- "feedback": tu explicación detallada`;

  const reviewModel = flashModel.withStructuredOutput(reviewSchema, { name: "review_result" });
  const review = await reviewModel.invoke(prompt);

  return {
    revisorStatus: review.status,
    revisorFeedback: review.feedback
  };
}

// ---------------------------------------------------------------------------
// 3. CORRECTOR
// ---------------------------------------------------------------------------
export async function correctorNode(state: typeof ReportStateAnnotation.State) {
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
5. No ignores ningún punto del feedback.`;

  const fixedDraft = await structuredFlashModel.invoke(prompt);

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
export async function finalMasterNode(state: typeof ReportStateAnnotation.State) {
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
6. NO agregues encabezados tipo "Informe de..." al inicio.`;

  const finalDraft = await structuredFlashModel.invoke(prompt);

  return { draftReport: finalDraft };
}
