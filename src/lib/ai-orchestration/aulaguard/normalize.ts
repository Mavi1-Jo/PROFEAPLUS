export function normalizeInputForGuard(input: string | undefined): string {
  if (!input) return "";
  
  // Limitar longitud para evitar denegación de servicio por expresiones regulares
  const text = input.slice(0, 100000);

  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remover diacríticos
    .toLowerCase()
    .replace(/\s+/g, " ") // reducir espacios
    .replace(/\n{3,}/g, "\n\n") // reducir saltos excesivos
    .trim();
}

export function detectRepetition(normalizedInput: string, threshold: number): boolean {
  if (!normalizedInput || normalizedInput.length < threshold * 2) return false;

  // Detección simple: bloque de texto grande que se repite
  // No pretendemos hacer un detector universal perfecto, solo capturar casos obvios
  const half = Math.floor(normalizedInput.length / 2);
  const firstHalf = normalizedInput.slice(0, half);
  const secondHalf = normalizedInput.slice(half, half * 2);

  // Si la primera mitad es igual a la segunda, es repetición excesiva
  return firstHalf === secondHalf && firstHalf.length > threshold;
}
