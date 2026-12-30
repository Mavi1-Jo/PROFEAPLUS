/**
 * PROFEA-676: a quién corresponde un archivo exportado, según el nombre con que se guardó
 * (`…-docente-<fecha>` o `…-estudiante-<fecha>`). Los archivos antiguos sin esa marca quedan sin dato.
 */
export type TestPrepExportAudience = "teacher" | "student";

export function testPrepExportAudience(storagePath: string | null | undefined): TestPrepExportAudience | null {
  const match = String(storagePath ?? "").match(/-(docente|estudiante)-\d{12}(-[0-9a-f]{6})?\.(docx|pdf)$/);
  if (!match) return null;
  return match[1] === "docente" ? "teacher" : "student";
}
