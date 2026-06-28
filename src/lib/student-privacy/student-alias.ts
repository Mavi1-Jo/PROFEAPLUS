export type StudentAliasInput = {
  studentId: string;
  displayName?: string | null;
  courseId?: string | null;
  courseName?: string | null;
  gradeLevel?: string | null;
};

export type StudentAliasRecord = {
  studentId: string;
  safeAlias: string;
  teacherDisplayName?: string | null;
  courseLabel: string;
};

export type StudentAliasMap = {
  records: StudentAliasRecord[];
  getAliasByStudentId: (studentId: string) => string | null;
  getStudentIdByAlias: (safeAlias: string) => string | null;
  toAiSafeAliases: () => string[];
};

/**
 * Extrae un label corto de un curso (ej: "4° Básico B" -> "4B").
 * Si no puede extraerlo de forma segura o el input es muy complejo, retorna "Curso".
 */
export function normalizeCourseLabel(input?: string | null): string {
  if (!input) return "Curso";
  const trimmed = input.trim();
  
  if (trimmed.length === 0 || trimmed.length > 50) {
    return "Curso";
  }

  // Busca un número al principio (1-8), texto intermedio opcional, y una letra al final
  // Ej: "4° Básico B" -> "4" y "B" -> "4B"
  // Ej: "1ro Medio A" -> "1" y "A" -> "1A"
  const match = trimmed.match(/([1-8])(?:.*?)([A-Z])$/i);
  if (match) {
    return `${match[1]}${match[2].toUpperCase()}`;
  }

  return "Curso";
}

/**
 * Genera el string final del alias usando un prefijo, el curso y un índice con padding.
 */
export function createStudentAlias(params: {
  courseLabel?: string | null;
  index: number;
  prefix?: string;
}): string {
  const prefix = params.prefix || "Estudiante";
  const course = params.courseLabel || "Curso";
  const paddedIndex = params.index.toString().padStart(3, "0");
  
  return `${prefix} ${course}-${paddedIndex}`;
}

/**
 * Construye el mapa de alias para una lista de estudiantes.
 * El orden es determinístico basado en studentId para garantizar consistencia,
 * y no depende de los nombres reales.
 */
export function buildStudentAliasMap(
  students: StudentAliasInput[],
  options?: {
    defaultCourseLabel?: string;
    prefix?: string;
  }
): StudentAliasMap {
  // Filtramos registros sin studentId por seguridad y documentamos la razón.
  const validStudents = students.filter((s) => s.studentId);
  
  // Orden determinístico por studentId
  validStudents.sort((a, b) => a.studentId.localeCompare(b.studentId));

  const records: StudentAliasRecord[] = validStudents.map((student, idx) => {
    const defaultLabel = options?.defaultCourseLabel || "Curso";
    const courseLabel = student.courseName 
      ? normalizeCourseLabel(student.courseName) 
      : defaultLabel;
      
    const safeAlias = createStudentAlias({
      courseLabel,
      index: idx + 1,
      prefix: options?.prefix
    });

    return {
      studentId: student.studentId,
      safeAlias,
      teacherDisplayName: student.displayName, // Solo en memoria, nunca a IA
      courseLabel
    };
  });

  return {
    records,
    getAliasByStudentId: (studentId: string) => {
      const record = records.find(r => r.studentId === studentId);
      return record ? record.safeAlias : null;
    },
    getStudentIdByAlias: (safeAlias: string) => {
      const record = records.find(r => r.safeAlias === safeAlias);
      return record ? record.studentId : null;
    },
    toAiSafeAliases: () => {
      return records.map(r => r.safeAlias);
    }
  };
}

/**
 * Devuelve únicamente los campos seguros que pueden enviarse a la IA,
 * garantizando que propiedades sensibles como nombres, RUT, emails, o el id interno no viajen.
 */
export function stripTeacherOnlyFieldsForAi(
  records: StudentAliasRecord[]
): Array<{
  safeAlias: string;
  courseLabel: string;
}> {
  return records.map(r => ({
    safeAlias: r.safeAlias,
    courseLabel: r.courseLabel
  }));
}
