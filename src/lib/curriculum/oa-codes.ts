import type { LearningObjective } from "./curriculum-engine-types";

/**
 * PROFEA-714: codigos OA a persistir en evaluations.oa_codes.
 * Combina los OA elegidos del catalogo con los codigos "OA nn" escritos a mano,
 * normalizados ("OA 01"), sin duplicados y con un tope defensivo.
 */
export function extractOaCodes(
  selected: readonly LearningObjective[],
  manualText = "",
  max = 20,
): string[] {
  const out: string[] = [];
  const push = (raw: string) => {
    const m = raw.match(/OA\s*0*(\d+)/i);
    if (!m) return;
    const code = `OA ${m[1].padStart(2, "0")}`;
    if (!out.includes(code)) out.push(code);
  };
  for (const oa of selected) push(oa.code);
  for (const m of manualText.matchAll(/\bOA\s*\d+\b/gi)) push(m[0]);
  return out.slice(0, max);
}
