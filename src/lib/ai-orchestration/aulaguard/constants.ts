import { AulaGuardMode } from "./types";

export const DEFAULT_AULAGUARD_MODE: AulaGuardMode = "shadow";

// Umbrales locales (solo para clasificación, no económicos definitivos)
export const AULAGUARD_LIMITS = {
  LONG_INPUT_THRESHOLD: 15000, // caracteres
  EXTREME_INPUT_THRESHOLD: 50000,
  REPETITION_THRESHOLD: 200, // caracteres
  BULK_GENERATION_FILE_COUNT: 5,
};
