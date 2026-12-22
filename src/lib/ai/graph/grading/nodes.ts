import { z } from "zod";
import type { RunnableConfig } from "@langchain/core/runnables";
import { GradingStateAnnotation, RubricCriteria } from "./state";
import { GEMINI_GRADING_MODEL } from "../../models";
import { runGuardedAiGateway as runAiGateway } from "@/lib/ai-orchestration/aulaguard";
import type { AiGatewayRequest, AiGatewayJsonSchema } from "../../provider-gateway";

// Zod schema para forzar estructura estructurada garantizando el JSON de salida
export const evaluationSchema = z.object({
  suggested_grade: z.string().describe("Nota sugerida (escala 1.0-7.0 o puntaje según rúbrica)"),
  justification: z.string().describe("Explicación general consolidada de la calificación"),
  strengths: z.array(z.string()).describe("Lista de al menos 2 fortalezas detectadas"),
  improvements: z.array(z.string()).describe("Lista de al menos 2 áreas de mejora"),
  feedback_for_student: z.string().describe("Retroalimentación empática en segunda persona para el alumno"),
});

const reviewSchema = z.object({
  status: z.enum(["BIEN", "MAL"]).describe("BIEN si el borrador es justo y alineado con la rúbrica. MAL si es demasiado estricto, demasiado blando, tiene errores factuales o no se alinea con los criterios."),
  feedback: z.string().describe("Explicación detallada de los problemas encontrados (si MAL) o confirmación de calidad (si BIEN).")
});

const evaluationGatewaySchema: AiGatewayJsonSchema = {
  type: "object",
  properties: {
    suggested_grade: { type: "string" },
    justification: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    improvements: { type: "array", items: { type: "string" } },
    feedback_for_student: { type: "string" }
  },
  required: ["suggested_grade", "justification", "strengths", "improvements", "feedback_for_student"]
};

const reviewGatewaySchema: AiGatewayJsonSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["BIEN", "MAL"] },
    feedback: { type: "string" }
  },
  required: ["status", "feedback"]
};

function parseAndValidateJson<T>(text: string, schema: z.ZodSchema<T>): T {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Response is not valid JSON.");
  }
  return schema.parse(parsed);
}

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

Asigna una nota en escala de evaluación respectiva.`;
  }

  const criteriaList = rubric
    .map((c, i) => `${i + 1}. ${c.name} (máx ${c.maxPoints} pts): ${c.description}`)
    .join("\n");
  const totalPoints = rubric.reduce((sum, c) => sum + c.maxPoints, 0);

  return `RÚBRICA A APLICAR:
${criteriaList}

El puntaje total máximo es: ${totalPoints} puntos.`;
}

// PROFEA-962: el libro de notas guarda un número de 1,0 a 7,0.
const GRADE_FORMAT_RULE =
  'En "suggested_grade" escribe solo la nota en escala chilena de 1.0 a 7.0, como número (por ejemplo "5.5"), sin texto ni fracciones. Si hay puntaje, detállalo en la justificación junto con cómo lo convertiste a nota.';

// Constant safety metadata for sensitive grading_feedback operation
const GRADING_SAFETY_METADATA = {
  safeContextApplied: true,
  dataSafetyCheckApplied: true,
  teacherReviewRequired: true,
} as const;

// PROFEA-963: sin userId el Gateway no registra el costo de la llamada.
function getUserId(config?: RunnableConfig): string | undefined {
  const userId = config?.configurable?.userId;
  return typeof userId === "string" ? userId : undefined;
}

// ---------------------------------------------------------------------------
// 1. EVALUADOR INICIAL
// Prompt basado en: PROFEAPLUS prompts/v1/grading.json (system_instructions + prompt_template)
// ---------------------------------------------------------------------------
export async function evaluatorNode(state: typeof GradingStateAnnotation.State, config?: RunnableConfig) {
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
5. Asigna la nota considerando el nivel real del trabajo, sin ser excesivamente permisivo ni punitivo.
6. ${GRADE_FORMAT_RULE}`;

  const request: AiGatewayRequest = {
    operation: "grading_feedback",
    model: GEMINI_GRADING_MODEL,
    prompt: textPrompt,
    responseSchema: evaluationGatewaySchema,
    temperature: 0.3,
    safetyMetadata: GRADING_SAFETY_METADATA,
    userId: getUserId(config),
  };

  const response = await runAiGateway(request);
  const draft = parseAndValidateJson(response.text, evaluationSchema);

  return { draftEvaluation: draft };
}

// ---------------------------------------------------------------------------
// 2. REVISOR
// ---------------------------------------------------------------------------
export async function reviewerNode(state: typeof GradingStateAnnotation.State, config?: RunnableConfig) {
  const rubricInstructions = buildRubricInstructions(state.rubricCriteria);

  const prompt = `Eres un Profesor Jefe Revisor experimentado en el sistema educativo. Tu rol es auditar borradores de evaluación para garantizar justicia y coherencia pedagógica.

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

  const request: AiGatewayRequest = {
    operation: "grading_feedback",
    model: GEMINI_GRADING_MODEL,
    prompt,
    responseSchema: reviewGatewaySchema,
    temperature: 0.4,
    safetyMetadata: GRADING_SAFETY_METADATA,
    userId: getUserId(config),
  };

  const response = await runAiGateway(request);
  const review = parseAndValidateJson(response.text, reviewSchema);

  return {
    revisorStatus: review.status,
    revisorFeedback: review.feedback
  };
}

// ---------------------------------------------------------------------------
// 3. CORRECTOR
// ---------------------------------------------------------------------------
export async function correctorNode(state: typeof GradingStateAnnotation.State, config?: RunnableConfig) {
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
5. No ignores ningún punto del feedback; cada observación debe reflejarse en el resultado.
6. ${GRADE_FORMAT_RULE}`;

  const request: AiGatewayRequest = {
    operation: "grading_feedback",
    model: GEMINI_GRADING_MODEL,
    prompt,
    responseSchema: evaluationGatewaySchema,
    temperature: 0.4,
    safetyMetadata: GRADING_SAFETY_METADATA,
    userId: getUserId(config),
  };

  const response = await runAiGateway(request);
  const fixedDraft = parseAndValidateJson(response.text, evaluationSchema);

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
export async function finalMasterNode(state: typeof GradingStateAnnotation.State, config?: RunnableConfig) {
  const prompt = `Eres el Revisor Maestro del sistema de evaluación educativa chilena. Tu único trabajo es pulir la redacción final de una evaluación ya aprobada.

Borrador Final Aprobado:
${JSON.stringify(state.draftEvaluation, null, 2)}

INSTRUCCIONES:
1. NO alteres la nota sugerida ni los puntos asignados.
2. Mejora la prosa de la justificación para que sea clara y profesional.
3. Mejora el feedback_for_student para que suene cálido, motivador y empático — como si un buen profesor le hablara directamente al alumno.
4. Asegúrate de que las fortalezas y mejoras estén expresadas de forma concreta, no genérica.
5. El tono final debe ser el de un docente que cree en el potencial de su estudiante.`;

  const request: AiGatewayRequest = {
    operation: "grading_feedback",
    model: GEMINI_GRADING_MODEL,
    prompt,
    responseSchema: evaluationGatewaySchema,
    temperature: 0.4,
    safetyMetadata: GRADING_SAFETY_METADATA,
    userId: getUserId(config),
  };

  const response = await runAiGateway(request);
  const finalDraft = parseAndValidateJson(response.text, evaluationSchema);

  return { draftEvaluation: finalDraft };
}
