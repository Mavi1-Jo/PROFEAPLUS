export const EDUCATIONAL_SIGNALS = [
  "clase", "estudiante", "alumno", "alumna", "curso", "asignatura", 
  "objetivo de aprendizaje", "oa", "evaluacion", "prueba", "rubrica", 
  "planificacion", "guia", "actividad", "taller", "apoderado", 
  "convivencia", "orientacion", "inclusion", "educacion diferencial", 
  "adaptacion curricular", "retroalimentacion", "colegio", "escuela", 
  "liceo", "docente", "profesor", "profesora", "pedagogia", 
  "aprendizaje", "material educativo", "gestion academica", 
  "desarrollo profesional docente", "tecnologia educativa", 
  "programacion educativa", "automatizacion escolar", 
  "analisis de notas", "resultados academicos", "ensayo",
  "matematica", "lenguaje", "historia", "ciencias", "ingles", "artes"
];

export function countEducationalSignals(normalizedInput: string): number {
  if (!normalizedInput) return 0;
  let count = 0;
  for (const signal of EDUCATIONAL_SIGNALS) {
    if (normalizedInput.includes(signal)) {
      count++;
    }
  }
  return count;
}
