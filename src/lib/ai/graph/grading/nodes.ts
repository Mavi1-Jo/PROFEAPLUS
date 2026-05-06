import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import { GradingStateAnnotation, RubricCriteria } from "./state";
import { GEMINI_GRADING_MODEL } from "@/lib/ai/models";

// Validación de API Key
if (!process.env.GEMINI_API_KEY) {
  console.warn("[AI_CONFIG_WARNING] GEMINI_API_KEY is not set. Grading will fail.");
}

// Modelos a utilizar
const liteModel = new ChatGoogleGenerativeAI({
  model: GEMINI_GRADING_MODEL,
  temperature: 0.3,
  apiKey: process.env.GEMINI_API_KEY,
});

const flashModel = new ChatGoogleGenerativeAI({
  model: GEMINI_GRADING_MODEL,
  temperature: 0.4,
  apiKey: process.env.GEMINI_API_KEY,
});

// Zod schema para forzar estructura estructurada garantizando el JSON de salida
export const evaluationSchema = z.object({
  suggested_grade: z.string().describe("Nota sugerida (escala 1.0-7.0 o puntaje segÃºn rÃºbrica)"),
  justification: z.string().describe("ExplicaciÃ³n general consolidada de la calificaciÃ³n"),
  strengths: z.array(z.string()).describe("Lista de al menos 2 fortalezas detectadas"),
  improvements: z.array(z.string()).describe("Lista de al menos 2 Ã¡reas de mejora"),
  feedback_for_student: z.string().describe("RetroalimentaciÃ³n empÃ¡tica en segunda persona para el alumno"),
});

const structuredLiteModel = liteModel.withStructuredOutput(evaluationSchema, {
  name: "evaluation_result"
});

const structuredFlashModel = flashModel.withStructuredOutput(evaluationSchema, {
  name: "evaluation_result"
});

// ---------------------------------------------------------------------------
// Helpers de rÃºbrica (basados en rubric_instructions_templates de grading.json)
// ---------------------------------------------------------------------------

function buildRubricInstructions(rubric: RubricCriteria[]): string {
  if (!rubric || rubric.length === 0) {
    return `No se proporcionÃ³ una rÃºbrica especÃ­fica. EvalÃºa de forma general considerando:
- Coherencia y claridad
- Profundidad del contenido
- OrtografÃ­a y redacciÃ³n
- Creatividad o pensamiento crÃ­tico

Asigna una nota en escala chilena (1.0 a 7.0).`;
  }

  const criteriaList = rubric
    .map((c, i) => `${i + 1}. ${c.name} (mÃ¡x ${c.maxPoints} pts): ${c.description}`)
    .join("\n");
  const totalPoints = rubric.reduce((sum, c) => sum + c.maxPoints, 0);

  return `RÃšBRICA A APLICAR:
${criteriaList}

El puntaje total mÃ¡ximo es: ${totalPoints} puntos.`;
}

// ---------------------------------------------------------------------------
// 1. EVALUADOR INICIAL
// Prompt basado en: PROFEAPLUS prompts/v1/grading.json (system_instructions + prompt_template)
// ---------------------------------------------------------------------------
export async function evaluatorNode(state: typeof GradingStateAnnotation.State) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const textPrompt = `Eres un asistente de evaluaciÃ³n educativa chilena. Tu tarea es evaluar la respuesta o el archivo adjunto de un alumno de forma justa y constructiva, proporcionando una justificaciÃ³n clara basada en criterios pedagÃ³gicos y retroalimentaciÃ³n diferenciada para el estudiante.

EVALUACIÃ“N: "${state.title}"

${rubricInstructions}

RESPUESTA DEL ALUMNO (Texto):
"""
${state.studentResponse || "(No hay texto escrito, analizar las imÃ¡genes adjuntas cuidadosamente.)"}
"""

REGLAS:
1. SÃ© justo y objetivo. Analiza el contenido de las imÃ¡genes o PDFs si se adjuntaron.
2. La retroalimentaciÃ³n debe ser empÃ¡tica y motivadora.
3. Identifica al menos 2 fortalezas y 2 Ã¡reas de mejora.
4. Si hay rÃºbrica, la justificaciÃ³n debe referirse a los criterios especÃ­ficos.
5. Asigna la nota considerando el nivel real del trabajo, sin ser excesivamente permisivo ni punitivo.`;

  type MsgPart = { type: "text"; text: string } | { type: "image_url"; image_url: string };
  const messageContent: MsgPart[] = [{ type: "text", text: textPrompt }];

  if (state.files && state.files.length > 0) {
    for (const file of state.files) {
      if (file.base64 && file.type) {
        messageContent.push({
          type: "image_url",
          image_url: `data:${file.type};base64,${file.base64}`
        });
      }
    }
  }

  const draft = await structuredLiteModel.invoke([new HumanMessage({ content: messageContent })]);

  return { draftEvaluation: draft };
}

// ---------------------------------------------------------------------------
// 2. REVISOR
// ---------------------------------------------------------------------------
const reviewSchema = z.object({
  status: z.enum(["BIEN", "MAL"]).describe("BIEN si el borrador es justo y alineado con la rÃºbrica. MAL si es demasiado estricto, demasiado blando, tiene errores factuales o no se alinea con los criterios."),
  feedback: z.string().describe("ExplicaciÃ³n detallada de los problemas encontrados (si MAL) o confirmaciÃ³n de calidad (si BIEN).")
});

export async function reviewerNode(state: typeof GradingStateAnnotation.State) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const prompt = `Eres un Profesor Jefe Revisor experimentado en el sistema educativo chileno. Tu rol es auditar borradores de evaluaciÃ³n para garantizar justicia y coherencia pedagÃ³gica.

Respuesta original del alumno:
"""
${state.studentResponse || "(El alumno entregÃ³ archivos adjuntos, no texto.)"}
"""

${rubricInstructions}

Borrador de evaluaciÃ³n propuesto:
${JSON.stringify(state.draftEvaluation, null, 2)}

INSTRUCCIONES DE REVISIÃ“N:
1. Verifica que la nota sugerida sea coherente con las fortalezas y mejoras identificadas.
2. Verifica que la justificaciÃ³n se alinee con los criterios de la rÃºbrica (si existe).
3. EvalÃºa si la retroalimentaciÃ³n al alumno es constructiva, empÃ¡tica y especÃ­fica.
4. Si detectas que el borrador es excesivamente severo, excesivamente permisivo, o contiene obviedades genÃ©ricas, mÃ¡rcalo como MAL con instrucciones claras de correcciÃ³n.
5. Si el borrador es justo, coherente y bien fundamentado, mÃ¡rcalo como BIEN.`;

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
export async function correctorNode(state: typeof GradingStateAnnotation.State) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const isHuman = !!state.humanFeedback;
  const feedbackToApply = isHuman ? state.humanFeedback : state.revisorFeedback;
  const feedbackOrigin = isHuman ? "el profesor (feedback humano)" : "el revisor automÃ¡tico";

  const prompt = `Eres el Agente Corrector del sistema de evaluaciÃ³n educativa chilena. Tu tarea es corregir un borrador de evaluaciÃ³n aplicando fielmente el feedback recibido.

${rubricInstructions}

Borrador actual a corregir:
${JSON.stringify(state.draftEvaluation, null, 2)}

FEEDBACK DE CORRECCIÃ“N (proveniente de ${feedbackOrigin}):
"${feedbackToApply}"

INSTRUCCIONES:
1. Aplica TODOS los cambios solicitados en el feedback de forma fiel y completa.
2. Si el feedback pide ajustar la nota, ajÃºstala y actualiza la justificaciÃ³n acorde.
3. MantÃ©n la coherencia entre nota, fortalezas, mejoras y retroalimentaciÃ³n.
4. La retroalimentaciÃ³n al alumno debe seguir siendo empÃ¡tica y en segunda persona.
5. No ignores ningÃºn punto del feedback; cada observaciÃ³n debe reflejarse en el resultado.`;

  const fixedDraft = await structuredFlashModel.invoke(prompt);

  return {
    draftEvaluation: fixedDraft,
    revisorStatus: null,
    humanFeedback: "",
    iterationCount: isHuman ? 1 : (state.iterationCount ?? 0) + 1,
  };
}

// ---------------------------------------------------------------------------
// 4. MAESTRO FINAL
// ---------------------------------------------------------------------------
export async function finalMasterNode(state: typeof GradingStateAnnotation.State) {
  const prompt = `Eres el Revisor Maestro del sistema de evaluaciÃ³n educativa chilena. Tu Ãºnico trabajo es pulir la redacciÃ³n final de una evaluaciÃ³n ya aprobada.

Borrador Final Aprobado:
${JSON.stringify(state.draftEvaluation, null, 2)}

INSTRUCCIONES:
1. NO alteres la nota sugerida ni los puntos asignados.
2. Mejora la prosa de la justificaciÃ³n para que sea clara y profesional.
3. Mejora el feedback_for_student para que suene cÃ¡lido, motivador y empÃ¡tico â€” como si un buen profesor le hablara directamente al alumno.
4. AsegÃºrate de que las fortalezas y mejoras estÃ©n expresadas de forma concreta, no genÃ©rica.
5. El tono final debe ser el de un docente que cree en el potencial de su estudiante.`;

  const finalDraft = await structuredFlashModel.invoke(prompt);

  return { draftEvaluation: finalDraft };
}
