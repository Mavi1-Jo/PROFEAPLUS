import { prepareMonthlyPlanningFreeTextForAi } from "./data-safety-check";
import { compactSafeContext } from "./compact-safe-context";

export type MonthlyPlanningAiSafeContextInput = {
  action: "analyze_document" | "generate_materials" | "adjust_material";
  plan: {
    subject: string;
    level: string | null;
    monthYear: string;
    generalObjective: string | null;
    inclusiveFocus: boolean;
    weeksCount?: number;
    hoursPerWeek?: number | null;
    teachingStyle?: string | null;
  };
  courseContextBlock?: string;
  docText?: string | null;
  docIsShort?: boolean;
  modeInstructions?: string;
  week?: {
    weekNumber: number;
    weekLabel: string | null;
    proposedObjectives: string | null;
    proposedContent: string | null;
    proposedActivities: string | null;
  };
  material?: {
    materialType?: string;
    originalContent?: string;
    requestedLabels?: string;
    materialInstructionsList?: string;
    instruction?: string;
  };
};

export type MonthlyPlanningAiSafeContextResult = {
  safePromptContext: string;
  blocked: boolean;
  teacherMessage?: string;
};

export function buildMonthlyPlanningAiSafeContext(
  input: MonthlyPlanningAiSafeContextInput
): MonthlyPlanningAiSafeContextResult {
  // We must sanitize all free text fields that could contain PII
  const fieldsToSanitize = [
    input.plan?.generalObjective,
    input.plan?.teachingStyle,
    input.docText,
    input.week?.weekLabel,
    input.week?.proposedObjectives,
    input.week?.proposedContent,
    input.week?.proposedActivities,
    input.material?.originalContent,
    input.material?.instruction,
  ];

  for (const text of fieldsToSanitize) {
    if (text) {
      const { safetyResult } = prepareMonthlyPlanningFreeTextForAi(text);
      if (safetyResult.level === "red") {
        return {
          safePromptContext: "",
          blocked: true,
          teacherMessage: safetyResult.teacherMessage,
        };
      }
    }
  }

  const compactInput = compactSafeContext(input).compacted;

  // Sanitized values
  const safeGeneralObjective = prepareMonthlyPlanningFreeTextForAi(compactInput.plan?.generalObjective).safeText || "no especificado";
  const safeTeachingStyle = prepareMonthlyPlanningFreeTextForAi(compactInput.plan?.teachingStyle).safeText || "no especificado";
  const safeDocText = prepareMonthlyPlanningFreeTextForAi(compactInput.docText).safeText || "";
  
  const safeWeekLabel = prepareMonthlyPlanningFreeTextForAi(compactInput.week?.weekLabel).safeText || "sin etiqueta";
  const safeObjectives = prepareMonthlyPlanningFreeTextForAi(compactInput.week?.proposedObjectives).safeText || "no especificados";
  const safeContent = prepareMonthlyPlanningFreeTextForAi(compactInput.week?.proposedContent).safeText || "no especificados";
  const safeActivities = prepareMonthlyPlanningFreeTextForAi(compactInput.week?.proposedActivities).safeText || "no especificadas";
  
  const safeOriginalContent = prepareMonthlyPlanningFreeTextForAi(compactInput.material?.originalContent).safeText || "";
  const safeInstruction = prepareMonthlyPlanningFreeTextForAi(compactInput.material?.instruction).safeText || "";

  const hoursInfo = compactInput.plan?.hoursPerWeek ? `\n- Horas/clases por semana: ${compactInput.plan.hoursPerWeek}` : "";
  const styleInfo = compactInput.plan?.teachingStyle ? `\n- Estilo de trabajo: ${safeTeachingStyle}` : "";
  const modeSuffix = compactInput.modeInstructions ?? "";

  const safetyInstructions = `
Reglas de seguridad:
- Redactar como borrador para revisión docente.
- Priorizar planificación curricular y pedagógica.
- No mencionar nombres reales.
- No inventar datos.
- No diagnosticar.
- No atribuir causas familiares o clínicas.
- No tomar decisiones finales.
- No crear rankings de riesgo, conducta o potencial.
- No usar lenguaje estigmatizante.
- Usar lenguaje observable, respetuoso y orientado al aprendizaje.
- teacherReviewRequired: true`;

  let prompt = "";

  if (compactInput.action === "analyze_document") {
    let docBlock: string;
    if (safeDocText && !compactInput.docIsShort) {
      docBlock = `\nDocumento curricular del docente (fragmento):\n"""\n${safeDocText}\n"""\n\nInstrucciones:\n- Propón exactamente ${compactInput.plan?.weeksCount} semana(s) de clases basadas en el documento.\n- Cada semana debe tener: número de semana (1 a ${compactInput.plan?.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Basa la propuesta en el documento entregado; no inventes contenidos ajenos.`;
    } else if (safeDocText && compactInput.docIsShort) {
      docBlock = `\nReferencia curricular del docente: "${safeDocText}"\n\nInstrucciones:\n- Propón exactamente ${compactInput.plan?.weeksCount} semana(s) de clases usando la referencia como pista temática junto con los datos del plan.\n- Cada semana debe tener: número de semana (1 a ${compactInput.plan?.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Construye una propuesta coherente con la asignatura, nivel y objetivo general.`;
    } else {
      docBlock = `\nNo se proporcionó documento base. Construye la propuesta de mapa mensual usando los datos del plan indicados arriba (asignatura, nivel, objetivo general, semanas${hoursInfo ? ", horas por semana" : ""}${styleInfo ? ", estilo de trabajo" : ""}).\n\nInstrucciones:\n- Propón exactamente ${compactInput.plan?.weeksCount} semana(s) de clases coherentes con la asignatura y nivel.\n- Cada semana debe tener: número de semana (1 a ${compactInput.plan?.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Construye una progresión didáctica lógica para el mes, sin inventar datos ajenos al contexto del plan.`;
    }

    prompt = `Eres un asistente pedagógico de PROFEA. Tu tarea es proponer un mapa mensual de semanas de clases para un docente.

Datos de la planificación:
- Asignatura: ${compactInput.plan?.subject}
- Nivel: ${compactInput.plan?.level ?? "no especificado"}
- Mes/año: ${compactInput.plan?.monthYear}
- Cantidad de semanas: ${compactInput.plan?.weeksCount}
- Objetivo general: ${safeGeneralObjective}
- Enfoque inclusivo: ${compactInput.plan?.inclusiveFocus ? "Sí" : "No"}${hoursInfo}${styleInfo}
${compactInput.courseContextBlock ?? ""}${docBlock}
- Lenguaje claro, útil y orientado al docente.
${safetyInstructions}
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

  } else if (compactInput.action === "generate_materials") {
    const docTextSection = safeDocText ? `\nFragmento del documento curricular de referencia:\n"""\n${safeDocText}\n"""` : "";
    
    prompt = `Eres un asistente pedagógico de PROFEA para docentes. Genera un paquete de material(es) pedagógico(s) para la semana de clases indicada.

Materiales a generar: ${compactInput.material?.requestedLabels ?? ""}

Datos de la planificación:
- Asignatura: ${compactInput.plan?.subject}
- Nivel: ${compactInput.plan?.level ?? "no especificado"}
- Mes/año: ${compactInput.plan?.monthYear}
- Objetivo general del mes: ${safeGeneralObjective}
- Enfoque inclusivo: ${compactInput.plan?.inclusiveFocus ? "Sí — considera adaptaciones para diversidad" : "No"}

Datos de la semana:
- Semana N°: ${compactInput.week?.weekNumber}
- Etiqueta: ${safeWeekLabel}
- Objetivos propuestos: ${safeObjectives}
- Contenidos: ${safeContent}
- Actividades sugeridas: ${safeActivities}
${docTextSection}
Instrucciones por material:
${compactInput.material?.materialInstructionsList ?? ""}

Reglas generales:
- El "title" de cada material: título descriptivo corto (máx. 120 caracteres).
- El "content_text": desarrollo completo del material.
- Lenguaje claro, práctico y orientado al docente.
${safetyInstructions}
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

  } else if (compactInput.action === "adjust_material") {
    prompt = `Eres un asistente pedagógico de PROFEA para docentes. Tu tarea es ajustar un material pedagógico existente según las instrucciones del docente.

Datos de la planificación:
- Asignatura: ${compactInput.plan?.subject}
- Nivel: ${compactInput.plan?.level ?? "no especificado"}
- Mes/año: ${compactInput.plan?.monthYear}
- Objetivo general: ${safeGeneralObjective}
- Enfoque inclusivo: ${compactInput.plan?.inclusiveFocus ? "Sí" : "No"}

Semana:
- Semana N°: ${compactInput.week?.weekNumber}
- Etiqueta: ${safeWeekLabel}
- Objetivos: ${safeObjectives}

Material original (tipo: ${compactInput.material?.materialType}):
"""
${safeOriginalContent}
"""

Instrucción del docente para el ajuste:
"${safeInstruction}"

Reglas:
- Genera una versión mejorada del material según la instrucción del docente.
- Mantén el tipo de material (${compactInput.material?.materialType}) y el propósito original.
- El "title" debe ser descriptivo y diferente al original para que el docente lo distinga.
- El "content_text" es el material ajustado completo.
- Lenguaje claro, práctico y orientado al docente.
${safetyInstructions}
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;
  }

  return {
    safePromptContext: prompt,
    blocked: false,
  };
}
