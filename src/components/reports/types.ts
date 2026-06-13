export interface Course {
  id: string;
  name: string;
  level: string | null;
}

export interface Student {
  id: string;
  first_name: string;
  last_name: string;
}

export const DOC_TYPES = [
  { value: "informe_semestral", label: "Informe Semestral" },
  { value: "informe_conductual", label: "Informe Conductual" },
  { value: "informe_progreso", label: "Informe de Progreso" },
  { value: "informe_personalidad", label: "Informe de Personalidad" },
  { value: "otro", label: "Otro Informe" },
];
