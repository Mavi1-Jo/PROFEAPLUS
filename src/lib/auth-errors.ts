export function isAuthError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const normalized = message.toLowerCase();
  return (
    normalized.includes("unauthorized") ||
    normalized.includes("no autenticado") ||
    normalized.includes("not authenticated") ||
    normalized.includes("auth session missing") ||
    normalized.includes("jwt") ||
    normalized.includes("session")
  );
}
