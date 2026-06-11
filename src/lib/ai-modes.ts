export type LegacyAiMode = "ahorro" | "standard" | "completo";
export type AiDepthMode = "fast" | "recommended" | "advanced";

export const AI_MODES_UI = [
  {
    id: "ahorro", // Mantenemos ID legacy para compatibilidad
    value: "ahorro",
    label: "Rápido",
    description: "Ideal para borradores simples, ideas iniciales o ajustes breves."
  },
  {
    id: "standard",
    value: "standard",
    label: "Recomendado",
    description: "La mejor opción para el trabajo diario. Equilibra calidad, velocidad y continuidad."
  },
  {
    id: "completo",
    value: "completo",
    label: "Avanzado",
    description: "Para tareas importantes que requieren mayor análisis, detalle o profundidad. Puede usar más capacidad de IA y tener límites temporales."
  }
];

export function getAiModeWeight(mode: LegacyAiMode | AiDepthMode | string | undefined | null): number {
  if (!mode) return 1;
  if (mode === "completo" || mode === "advanced") return 2;
  // Ahorro/fast y Standard/recommended ambos valen 1 en task_weight base.
  // La diferencia radica en que fast puede usar basic tier si está disponible.
  return 1;
}

export function getSuggestedTier(mode: LegacyAiMode | AiDepthMode | string | undefined | null): "basic" | "standard" | "advanced" {
  if (!mode) return "standard";
  if (mode === "ahorro" || mode === "fast") return "standard"; // Podría ser basic en un futuro, mantenemos conservador.
  if (mode === "completo" || mode === "advanced") return "advanced";
  return "standard";
}

export function normalizeAiDepthMode(mode: string | null | undefined): LegacyAiMode {
  if (mode === "fast" || mode === "ahorro") return "ahorro";
  if (mode === "advanced" || mode === "completo") return "completo";
  return "standard";
}
