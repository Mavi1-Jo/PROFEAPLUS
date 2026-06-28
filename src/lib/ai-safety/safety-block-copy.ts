export type SafetyBlockReason =
  | "personal_data"
  | "health_or_diagnosis"
  | "family_or_judicial"
  | "automatic_decision"
  | "ranking_or_prediction"
  | "sensitive_document"
  | "unknown";

export interface SafetyBlockCopy {
  title: string;
  description: string;
  suggestion: string;
  example: string;
}

export function getSafetyBlockCopy(reason?: SafetyBlockReason): SafetyBlockCopy {
  switch (reason) {
    case "personal_data":
      return {
        title: "Datos personales detectados",
        description: "Para proteger la privacidad del estudiante, no enviaremos nombres, RUT, correos, teléfonos ni identificadores a la IA.",
        suggestion: "Reformula usando solo el objetivo pedagógico o la necesidad observable.",
        example: "“Genera una estrategia para reforzar comprensión lectora, sin datos personales.”"
      };
    case "health_or_diagnosis":
      return {
        title: "Información sensible detectada",
        description: "Los datos de salud, diagnósticos o informes psicopedagógicos no deben enviarse a la IA.",
        suggestion: "Describe solo apoyos pedagógicos observables.",
        example: "“Propón actividades con instrucciones breves, pasos claros y pausas guiadas.”"
      };
    case "family_or_judicial":
      return {
        title: "Contexto familiar o judicial detectado",
        description: "Para proteger al estudiante, no usamos IA con información familiar, judicial o privada.",
        suggestion: "Reformula como una necesidad pedagógica general.",
        example: "“Redacta un mensaje general de apoyo al proceso de aprendizaje, sin mencionar situaciones personales.”"
      };
    case "automatic_decision":
      return {
        title: "La decisión debe seguir siendo docente",
        description: "La IA puede ayudar a preparar un borrador, pero no debe decidir notas, sanciones, promociones o apoyos críticos.",
        suggestion: "Pide una pauta, criterios o alternativas para revisar profesionalmente.",
        example: "“Sugiere criterios de retroalimentación para que el docente evalúe la respuesta.”"
      };
    case "ranking_or_prediction":
      return {
        title: "Predicción o ranking sensible",
        description: "No generamos rankings de riesgo, conducta o potencial de estudiantes con IA.",
        suggestion: "Solicita apoyos pedagógicos generales sin clasificar personas.",
        example: "“Sugiere estrategias preventivas para mejorar participación del curso.”"
      };
    case "sensitive_document":
      return {
        title: "Documento sensible detectado",
        description: "No enviaremos documentos con datos personales o información sensible a la IA.",
        suggestion: "Retira datos identificables y conserva solo el objetivo pedagógico.",
        example: "“Resume recomendaciones generales para organizar una clase inclusiva.”"
      };
    case "unknown":
    default:
      return {
        title: "Contenido sensible detectado",
        description: "Para proteger a la comunidad educativa, no enviaremos este contenido a la IA.",
        suggestion: "Reformula usando solo información pedagógica general.",
        example: "“Genera una propuesta de apoyo basada en necesidades observables, sin datos personales.”"
      };
  }
}
