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
  suggested_grade: z.string().describe("Nota sugerida (escala 1.0-7.0 o puntaje según rúbrica)"),
  justification: z.string().describe("Explicación general consolidada de la calificación"),
  strengths: z.array(z.string()).describe("Lista de al menos 2 fortalezas detectadas"),
  improvements: z.array(z.string()).describe("Lista de al menos 2 áreas de mejora"),
  feedback_for_student: z.string().describe("Retroalimentación empática en segunda persona para el alumno"),
});

const structuredLiteModel = liteModel.withStructuredOutput(evaluationSchema, {
  name: "evaluation_result"
});

const structuredFlashModel = flashModel.withStructuredOutput(evaluationSchema, {
  name: "evaluation_result"
});

// ---------------------------------------------------------------------------
// Helpers de rúbrica (basados en rubric_instructions_templates de grading.json)
// ---------------------------------------------------------------------------

function buildRubricInstructions(rubric: RubricCriteria[]): string {
  if (!rubric || rubric.length === 0) {
    return `No se proporcionó una rúbrica específica. Evalúa de forma general considerando:
- Coherencia y claridad
- Profundidad del contenido
- Ortografía y redacción
- Creatividad o pensamiento crítico

Asigna una nota en escala chilena (1.0 a 7.0).`;
  }

  const criteriaList = rubric
    .map((c, i) => `${i + 1}. ${c.name} (máx ${c.maxPoints} pts): ${c.description}`)
    .join("\n");
  const totalPoints = rubric.reduce((sum, c) => sum + c.maxPoints, 0);

  return `RÚBRICA A APLICAR:
${criteriaList}

El puntaje total máximo es: ${totalPoints} puntos.`;
}

// ---------------------------------------------------------------------------
// 1. EVALUADOR INICIAL
// Prompt basado en: PROFEAPLUS prompts/v1/grading.json (system_instructions + prompt_template)
// ---------------------------------------------------------------------------
export async function evaluatorNode(state: typeof GradingStateAnnotation.State) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const textPrompt = `Eres un asistente de evaluación educativa chilena. Tu tarea es evaluar la respuesta o el archivo adjunto de un alumno de forma justa y constructiva, proporcionando una justificación clara basada en criterios pedagógicos y retroalimentación diferenciada para el estudiante.

EVALUACIÓN: "${state.title}"

${rubricInstructions}

RESPUESTA DEL ALUMNO (Texto):
"""
${state.studentResponse || "(No hay texto escrito, analizar las imágenes adjuntas cuidadosamente.)"}
"""

REGLAS:
1. Sé justo y objetivo. Analiza el contenido de las imágenes o PDFs si se adjuntaron.
2. La retroalimentación debe ser empática y motivadora.
3. Identifica al menos 2 fortalezas y 2 áreas de mejora.
4. Si hay rúbrica, la justificación debe referirse a los criterios específicos.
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
  status: z.enum(["BIEN", "MAL"]).describe("BIEN si el borrador es justo y alineado con la rúbrica. MAL si es demasiado estricto, demasiado blando, tiene errores factuales o no se alinea con los criterios."),
  feedback: z.string().describe("Explicación detallada de los problemas encontrados (si MAL) o confirmación de calidad (si BIEN).")
});

export async function reviewerNode(state: typeof GradingStateAnnotation.State) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const prompt = `Eres un Profesor Jefe Revisor experimentado en el sistema educativo chileno. Tu rol es auditar borradores de evaluación para garantizar justicia y coherencia pedagógica.

Respuesta original del alumno:
"""
${state.studentResponse || "(El alumno entregó archivos adjuntos, no texto.)"}
"""

${rubricInstructions}

Borrador de evaluación propuesto:
${JSON.stringify(state.draftEvaluation, null, 2)}

INSTRUCCIONES DE REVISIÓN:
1. Verifica que la nota sugerida sea coherente con las fortalezas y mejoras identificadas.
2. Verifica que la justificación se alinee con los criterios de la rúbrica (si existe).
3. Evalúa si la retroalimentación al alumno es constructiva, empática y específica.
4. Si detectas que el borrador es excesivamente severo, excesivamente permisivo, o contiene obviedades genéricas, márcalo como MAL con instrucciones claras de corrección.
5. Si el borrador es justo, coherente y bien fundamentado, márcalo como BIEN.`;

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
  const feedbackOrigin = isHuman ? "el profesor (feedback humano)" : "el revisor automático";

  const prompt = `Eres el Agente Corrector del sistema de evaluación educativa chilena. Tu tarea es corregir un borrador de evaluación aplicando fielmente el feedback recibido.

${rubricInstructions}

Borrador actual a corregir:
${JSON.stringify(state.draftEvaluation, null, 2)}

FEEDBACK DE CORRECCIÓN (proveniente de ${feedbackOrigin}):
"${feedbackToApply}"

INSTRUCCIONES:
1. Aplica TODOS los cambios solicitados en el feedback de forma fiel y completa.
2. Si el feedback pide ajustar la nota, ajústala y actualiza la justificación acorde.
3. Mantén la coherencia entre nota, fortalezas, mejoras y retroalimentación.
4. La retroalimentación al alumno debe seguir siendo empática y en segunda persona.
5. No ignores ningún punto del feedback; cada observación debe reflejarse en el resultado.`;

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
  const prompt = `Eres el Revisor Maestro del sistema de evaluación educativa chilena. Tu único trabajo es pulir la redacción final de una evaluación ya aprobada.

Borrador Final Aprobado:
${JSON.stringify(state.draftEvaluation, null, 2)}

INSTRUCCIONES:
1. NO alteres la nota sugerida ni los puntos asignados.
2. Mejora la prosa de la justificación para que sea clara y profesional.
3. Mejora el feedback_for_student para que suene cálido, motivador y empático — como si un buen profesor le hablara directamente al alumno.
4. Asegúrate de que las fortalezas y mejoras estén expresadas de forma concreta, no genérica.
5. El tono final debe ser el de un docente que cree en el potencial de su estudiante.`;

  const finalDraft = await structuredFlashModel.invoke(prompt);

  return { draftEvaluation: finalDraft };
}
