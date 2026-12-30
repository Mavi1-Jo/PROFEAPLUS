/**
 * PROFEA-278: la memoria pedagógica se escribe con el historial de un momento. Si después se registra
 * o modifica un antecedente (p. ej. se corrige una nota), queda desactualizada.
 */
export function memoryIsOutdated(
  memoryUpdatedAt: string | null | undefined,
  events: readonly { occurredAt: string; changedAt?: string }[],
): boolean {
  const written = Date.parse(memoryUpdatedAt ?? "");
  if (Number.isNaN(written)) return false;
  return events.some((event) => Date.parse(event.changedAt || event.occurredAt) > written);
}
