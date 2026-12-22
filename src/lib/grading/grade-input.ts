/**
 * PROFEA-962: lectura estricta de la nota que se registra en el libro.
 * parseFloat cortaba "3,5" en 3 y "7/10 (Nota 4.9)" en 7 sin avisar.
 */
export function parseGradeInput(text: string): number | null {
  const value = text.trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(value)) return null;
  return Number(value.replace(",", "."));
}

/** Solo se precarga en la casilla una sugerencia que sea una nota de 1,0 a 7,0. */
export function prefillGradeInput(suggested: string): string {
  const grade = parseGradeInput(suggested);
  return grade !== null && grade >= 1 && grade <= 7 ? suggested.trim() : "";
}
