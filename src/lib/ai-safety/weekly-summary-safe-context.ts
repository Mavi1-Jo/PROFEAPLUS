import { prepareWeeklySummaryFreeTextForAi } from "./data-safety-check";
import { compactSafeContext } from "./compact-safe-context";

export type BuildWeeklySummaryAiSafeContextInput = {
  weekStart: string;
  weekEnd: string;
  styleTone: string;
  modeInstructions: string;
  counts: {
    evaluationsTotal?: number;
    evaluationsClosed?: number;
    alertsOpen?: number;
    alertsResolved?: number;
    tasksOpen?: number;
    tasksDone?: number;
    messagesSent?: number;
  };
  logros: string[];
  riesgos: string[];
  topAlerts: Array<{ title: string; severity: string }>;
  topTasks: Array<{ title: string; priority: string }>;
};

export function buildWeeklySummaryAiSafeContext(
  input: BuildWeeklySummaryAiSafeContextInput
): { safePromptContext: string } {
  // Sanitize arrays using Data Safety Check
  const safeLogros: string[] = [];
  for (const logro of input.logros || []) {
    const { safeText, safetyResult } = prepareWeeklySummaryFreeTextForAi(logro);
    if (safetyResult.level !== "red" && safeText) safeLogros.push(safeText);
  }

  const safeRiesgos: string[] = [];
  for (const riesgo of input.riesgos || []) {
    const { safeText, safetyResult } = prepareWeeklySummaryFreeTextForAi(riesgo);
    if (safetyResult.level !== "red" && safeText) safeRiesgos.push(safeText);
  }

  const safeTopAlerts: string[] = [];
  for (const alert of input.topAlerts || []) {
    const { safeText, safetyResult } = prepareWeeklySummaryFreeTextForAi(alert.title);
    if (safetyResult.level !== "red" && safeText) {
      safeTopAlerts.push(`• [${alert.severity}] ${safeText}`);
    }
  }

  const safeTopTasks: string[] = [];
  for (const task of input.topTasks || []) {
    const { safeText, safetyResult } = prepareWeeklySummaryFreeTextForAi(task.title);
    if (safetyResult.level !== "red" && safeText) {
      safeTopTasks.push(`• [${task.priority}] ${safeText}`);
    }
  }

  const alertsSection =
    safeTopAlerts.length > 0 ? safeTopAlerts.join("\n") : "Sin alertas abiertas destacadas.";

  const tasksSection =
    safeTopTasks.length > 0 ? safeTopTasks.join("\n") : "Sin tareas pendientes destacadas.";

  const logrosSection =
    safeLogros.length > 0 ? safeLogros.join("; ") : "Sin logros específicos registrados.";

  const riesgosSection =
    safeRiesgos.length > 0 ? safeRiesgos.join("; ") : "Sin riesgos pedagógicos destacables.";

  const compactInput = compactSafeContext(input).compacted;

  const prompt = `Eres un asistente pedagógico de PROFEA. Escribe un resumen semanal claro, empático y accionable para el docente, usando tono ${compactInput.styleTone}.

Semana: ${compactInput.weekStart} al ${compactInput.weekEnd}

Contexto agregado:
- Evaluaciones: ${compactInput.counts?.evaluationsTotal ?? 0} activas, ${compactInput.counts?.evaluationsClosed ?? 0} cerradas.
- Alertas: ${compactInput.counts?.alertsOpen ?? 0} abiertas, ${compactInput.counts?.alertsResolved ?? 0} resueltas.
- Tareas: ${compactInput.counts?.tasksOpen ?? 0} abiertas, ${compactInput.counts?.tasksDone ?? 0} completadas.
- Comunicaciones: ${compactInput.counts?.messagesSent ?? 0} generadas.

Logros de la semana: ${logrosSection}
Riesgos detectados: ${riesgosSection}

Alertas abiertas prioritarias:
${alertsSection}

Tareas abiertas prioritarias:
${tasksSection}

Instrucciones de seguridad obligatorias (teacherReviewRequired: true):
- Redactar como borrador para revisión docente.
- Priorizar resumen agregado del curso.
- No mencionar nombres reales de estudiantes, apoderados ni docentes.
- No inventar datos.
- No diagnosticar clínicamente ni hacer juicios médicos.
- No atribuir causas familiares, judiciales o clínicas.
- No tomar decisiones finales (sanciones, promoción, repitencia).
- No crear rankings de riesgo, conducta o potencial.
- No usar lenguaje estigmatizante.
- Usar lenguaje observable, respetuoso y orientado al apoyo.
- Si un dato aparece censurado o minimizado, hablar en términos generales de los "estudiantes afectados".

Escribe el resumen en 3-4 párrafos cortos:
1. Balance general (logros y pendientes).
2. Riesgos clave que requieren atención pedagógica.
3. Próximos pasos prioritarios.
4. Cierre motivador breve.

Reglas de formato:
- Sin listas con viñetas; usa párrafos.
- Máximo 300 palabras.
- Sin saludos formales ni despedidas.${compactInput.modeInstructions || ""}`;

  return { safePromptContext: prompt };
}
