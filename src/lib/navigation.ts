export type NavigationGroupId =
  | "cursos_estudiantes"
  | "evaluaciones"
  | "seguimiento"
  | "planificacion"
  | "materiales"
  | "comunicaciones"
  | "configuracion"
  | "administracion";

export const NAVIGATION_GROUP_IDS: ReadonlySet<NavigationGroupId> = new Set([
  "cursos_estudiantes",
  "evaluaciones",
  "seguimiento",
  "planificacion",
  "materiales",
  "comunicaciones",
  "configuracion",
  "administracion",
]);

export const DEFAULT_EXPANDED_GROUPS: Record<NavigationGroupId, boolean> = {
  cursos_estudiantes: true,
  evaluaciones: true,
  seguimiento: true,
  planificacion: true,
  materiales: false,
  comunicaciones: false,
  configuracion: false,
  administracion: false,
};

export function mergeWithDefaults(
  saved: Partial<Record<NavigationGroupId, boolean>> | null
): Record<NavigationGroupId, boolean> {
  const merged = { ...DEFAULT_EXPANDED_GROUPS };
  if (saved) {
    for (const key of Object.keys(saved) as NavigationGroupId[]) {
      if (key in DEFAULT_EXPANDED_GROUPS && typeof saved[key] === "boolean") {
        merged[key] = saved[key] as boolean;
      }
    }
  }
  return merged;
}
