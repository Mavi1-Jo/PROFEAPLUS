/**
 * PROFEA-274: en una pregunta de alternativas, la respuesta correcta debe corresponder a una de ellas.
 * La respuesta puede venir como letra ("B", "b)", "Alternativa B: …") o como el texto de la alternativa.
 */
function normalize(value: unknown): string {
  return typeof value === "string"
    ? value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[.;]+$/, "")
    : "";
}

/** Las alternativas se guardan como { label, text } o como texto "A. ..." (ver la migración de preparación de pruebas). */
function toOption(option: unknown, index: number): { label: string; text: string } {
  if (typeof option === "string") {
    const value = normalize(option);
    const [, label, text] = value.match(/^\(?([a-z])[).:-] *(.+)$/) ?? [null, String.fromCharCode(97 + index), value];
    return { label: label!, text: text! };
  }
  const o = option as { label?: unknown; text?: unknown } | null;
  return { label: normalize(o?.label), text: normalize(o?.text) };
}

export function hasAnswerMismatch(questionType: string, options: unknown, correctAnswer: string | null): boolean {
  if (questionType !== "alternatives") return false;

  const list = (Array.isArray(options) ? options : []).map(toOption).filter((o) => o.label && o.text);
  if (list.length === 0) return true;

  const answer = normalize(correctAnswer);
  return !list.some(({ label, text }) => {
    if (answer === text) return true;
    const letter = label.replace(/[^a-z0-9]/g, "");
    const byLabel = new RegExp(
      `^(?:(?:la )?(?:respuesta|alternativa|opcion|letra)(?: correcta)?(?: es)?:? )?\\(?${letter}(?:$|[).:,-]| - | y | e )`
    );
    return letter !== "" && byLabel.test(answer);
  });
}
