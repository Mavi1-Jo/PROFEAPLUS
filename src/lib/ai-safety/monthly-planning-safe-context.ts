import { prepareMonthlyPlanningFreeTextForAi } from "./data-safety-check";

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
    input.plan.generalObjective,
    input.plan.teachingStyle,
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
          teacherMessage: "Detectamos información sensible en la planificación mensual. Para proteger a los estudiantes, elimina nombres, diagnósticos, datos familiares, información privada o decisiones finales y vuelve a intentarlo.",
        };
      }
    }
  }

  // Sanitized values
  const safeGeneralObjective = prepareMonthlyPlanningFreeTextForAi(input.plan.generalObjective).safeText || "no especificado";
  const safeTeachingStyle = prepareMonthlyPlanningFreeTextForAi(input.plan.teachingStyle).safeText || "no especificado";
  const safeDocText = prepareMonthlyPlanningFreeTextForAi(input.docText).safeText || "";
  
  const safeWeekLabel = prepareMonthlyPlanningFreeTextForAi(input.week?.weekLabel).safeText || "sin etiqueta";
  const safeObjectives = prepareMonthlyPlanningFreeTextForAi(input.week?.proposedObjectives).safeText || "no especificados";
  const safeContent = prepareMonthlyPlanningFreeTextForAi(input.week?.proposedContent).safeText || "no especificados";
  const safeActivities = prepareMonthlyPlanningFreeTextForAi(input.week?.proposedActivities).safeText || "no especificadas";
  
  const safeOriginalContent = prepareMonthlyPlanningFreeTextForAi(input.material?.originalContent).safeText || "";
  const safeInstruction = prepareMonthlyPlanningFreeTextForAi(input.material?.instruction).safeText || "";

  const hoursInfo = input.plan.hoursPerWeek ? `\n- Horas/clases por semana: ${input.plan.hoursPerWeek}` : "";
  const styleInfo = input.plan.teachingStyle ? `\n- Estilo de trabajo: ${safeTeachingStyle}` : "";
  const modeSuffix = input.modeInstructions ?? "";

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

  if (input.action === "analyze_document") {
    let docBlock: string;
    if (safeDocText && !input.docIsShort) {
      docBlock = `\nDocumento curricular del docente (fragmento):\n"""\n${safeDocText}\n"""\n\nInstrucciones:\n- Propón exactamente ${input.plan.weeksCount} semana(s) de clases basadas en el documento.\n- Cada semana debe tener: número de semana (1 a ${input.plan.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Basa la propuesta en el documento entregado; no inventes contenidos ajenos.`;
    } else if (safeDocText && input.docIsShort) {
      docBlock = `\nReferencia curricular del docente: "${safeDocText}"\n\nInstrucciones:\n- Propón exactamente ${input.plan.weeksCount} semana(s) de clases usando la referencia como pista temática junto con los datos del plan.\n- Cada semana debe tener: número de semana (1 a ${input.plan.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Construye una propuesta coherente con la asignatura, nivel y objetivo general.`;
    } else {
      docBlock = `\nNo se proporcionó documento base. Construye la propuesta de mapa mensual usando los datos del plan indicados arriba (asignatura, nivel, objetivo general, semanas${hoursInfo ? ", horas por semana" : ""}${styleInfo ? ", estilo de trabajo" : ""}).\n\nInstrucciones:\n- Propón exactamente ${input.plan.weeksCount} semana(s) de clases coherentes con la asignatura y nivel.\n- Cada semana debe tener: número de semana (1 a ${input.plan.weeksCount}), etiqueta descriptiva corta, objetivos propuestos, contenidos propuestos y actividades propuestos.\n- Construye una progresión didáctica lógica para el mes, sin inventar datos ajenos al contexto del plan.`;
    }

    prompt = `Eres un asistente pedagógico de PROFEA. Tu tarea es proponer un mapa mensual de semanas de clases para un docente.

Datos de la planificación:
- Asignatura: ${input.plan.subject}
- Nivel: ${input.plan.level ?? "no especificado"}
- Mes/año: ${input.plan.monthYear}
- Cantidad de semanas: ${input.plan.weeksCount}
- Objetivo general: ${safeGeneralObjective}
- Enfoque inclusivo: ${input.plan.inclusiveFocus ? "Sí" : "No"}${hoursInfo}${styleInfo}
${input.courseContextBlock ?? ""}${docBlock}
- Lenguaje claro, útil y orientado al docente.
${safetyInstructions}
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

  } else if (input.action === "generate_materials") {
    const docTextSection = safeDocText ? `\nFragmento del documento curricular de referencia:\n"""\n${safeDocText}\n"""` : "";
    
    prompt = `Eres un asistente pedagógico de PROFEA para docentes. Genera un paquete de material(es) pedagógico(s) para la semana de clases indicada.

Materiales a generar: ${input.material?.requestedLabels ?? ""}

Datos de la planificación:
- Asignatura: ${input.plan.subject}
- Nivel: ${input.plan.level ?? "no especificado"}
- Mes/año: ${input.plan.monthYear}
- Objetivo general del mes: ${safeGeneralObjective}
- Enfoque inclusivo: ${input.plan.inclusiveFocus ? "Sí — considera adaptaciones para diversidad" : "No"}

Datos de la semana:
- Semana N°: ${input.week?.weekNumber}
- Etiqueta: ${safeWeekLabel}
- Objetivos propuestos: ${safeObjectives}
- Contenidos: ${safeContent}
- Actividades sugeridas: ${safeActivities}
${docTextSection}
Instrucciones por material:
${input.material?.materialInstructionsList ?? ""}

Reglas generales:
- El "title" de cada material: título descriptivo corto (máx. 120 caracteres).
- El "content_text": desarrollo completo del material.
- Lenguaje claro, práctico y orientado al docente.
${safetyInstructions}
- Responde con JSON válido según el esquema exacto.${modeSuffix}`;

  } else if (input.action === "adjust_material") {
    prompt = `Eres un asistente pedagógico de PROFEA para docentes. Tu tarea es ajustar un material pedagógico existente según las instrucciones del docente.

Datos de la planificación:
- Asignatura: ${input.plan.subject}
- Nivel: ${input.plan.level ?? "no especificado"}
- Mes/año: ${input.plan.monthYear}
- Objetivo general: ${safeGeneralObjective}
- Enfoque inclusivo: ${input.plan.inclusiveFocus ? "Sí" : "No"}

Semana:
- Semana N°: ${input.week?.weekNumber}
- Etiqueta: ${safeWeekLabel}
- Objetivos: ${safeObjectives}

Material original (tipo: ${input.material?.materialType}):
"""
${safeOriginalContent}
"""

Instrucción del docente para el ajuste:
"${safeInstruction}"

Reglas:
- Genera una versión mejorada del material según la instrucción del docente.
- Mantén el tipo de material (${input.material?.materialType}) y el propósito original.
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
