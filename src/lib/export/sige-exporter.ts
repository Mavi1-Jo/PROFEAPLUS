/**
 * PROFE A+ — SIGE Official Exporter (Chile MINEDUC)
 * Per Prompt Maestro v18 §169, GAP-P2-02, REQ-079
 *
 * Implements export specifications for the Chilean Ministry of Education (MINEDUC)
 * Sistema de Información General de Estudiantes (SIGE):
 * - Acta de Calificaciones Parciales y Semestrales (Plantilla Oficial SIGE)
 * - Registro Mensual de Asistencia Escolar
 * - Validación de RUT chileno (módulo 11)
 * - Separación de RUN y Dígito Verificador (DV)
 * - Desglose de Apellidos y Nombres
 * - Formato numérico en escala chilena 1.0 a 7.0 con separador decimal estándar
 * - Codificación UTF-8 con BOM para apertura transparente en Microsoft Excel Windows
 */

import { validateChileanRUT } from "@/lib/country-pack/country-pack-service";

export interface SigeStudentEntry {
  studentId: string;
  rut?: string | null;
  firstName: string;
  lastName: string;
  gradeNumeric?: number | null;
  gradeText?: string | null;
  attendanceDays?: number | null;
  totalDays?: number | null;
  status?: string | null;
}

export interface SigeEvaluationExportInput {
  courseName: string;
  courseLevel?: string | null;
  schoolName?: string | null;
  evaluationTitle: string;
  subjectName?: string | null;
  academicYear?: number;
  semester?: 1 | 2;
  students: SigeStudentEntry[];
  decimalSeparator?: "," | ".";
}

export interface SigeAttendanceExportInput {
  courseName: string;
  schoolName?: string | null;
  academicYear: number;
  month: number; // 1-12
  totalSchoolDays: number;
  students: SigeStudentEntry[];
}

export interface SigeExportValidationIssue {
  studentId: string;
  studentName: string;
  field: "rut" | "grade" | "attendance";
  severity: "warning" | "error";
  message: string;
}

export interface SigeExportResult {
  success: boolean;
  filename: string;
  mimeType: string;
  content: string;
  rowCount: number;
  validRutsCount: number;
  invalidRutsCount: number;
  issues: SigeExportValidationIssue[];
}

/**
 * Normalizes and splits a Chilean RUT into { run, dv }.
 */
export function parseChileanRunDv(rawRut?: string | null): {
  run: string;
  dv: string;
  isValid: boolean;
} {
  if (!rawRut) {
    return { run: "", dv: "", isValid: false };
  }

  const clean = rawRut.replace(/[^0-9kK]/g, "").toUpperCase();
  if (clean.length < 2) {
    return { run: clean, dv: "", isValid: false };
  }

  const run = clean.slice(0, -1);
  const dv = clean.slice(-1);
  const isValid = validateChileanRUT(rawRut);

  return { run, dv, isValid };
}

/**
 * Splits a full name into [Apellido Paterno, Apellido Materno, Nombres].
 */
export function splitChileanNames(
  firstName: string,
  lastName: string
): { apellidoPaterno: string; apellidoMaterno: string; nombres: string } {
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();

  const lastParts = cleanLast.split(/\s+/).filter(Boolean);
  let apellidoPaterno = "";
  let apellidoMaterno = "";

  if (lastParts.length >= 2) {
    apellidoPaterno = lastParts[0];
    apellidoMaterno = lastParts.slice(1).join(" ");
  } else {
    apellidoPaterno = cleanLast;
    apellidoMaterno = "";
  }

  return {
    apellidoPaterno,
    apellidoMaterno,
    nombres: cleanFirst,
  };
}

/**
 * Formats a grade according to Chilean 1.0 to 7.0 MINEDUC requirements.
 */
export function formatSigeGrade(
  grade?: number | null,
  decimalSeparator: "," | "." = ","
): { formatted: string; status: string } {
  if (grade == null || isNaN(grade)) {
    return { formatted: "", status: "PENDIENTE" };
  }

  const clamped = Math.max(1.0, Math.min(7.0, grade));
  const rounded = (Math.round(clamped * 10) / 10).toFixed(1);
  const formatted = rounded.replace(".", decimalSeparator);

  const status = clamped >= 4.0 ? "APROBADO" : "REPROBADO";
  return { formatted, status };
}

/**
 * Generates official SIGE CSV for Course Evaluation Grades.
 */
export function generateSigeCalificacionesCsv(
  input: SigeEvaluationExportInput
): SigeExportResult {
  const issues: SigeExportValidationIssue[] = [];
  const decimalSep = input.decimalSeparator || ",";

  // SIGE Official Gradebook Header
  // RUN;DV;APELLIDO_PATERNO;APELLIDO_MATERNO;NOMBRES;CURSO;ASIGNATURA;CALIFICACION;ESTADO
  const headers = [
    "RUN",
    "DV",
    "APELLIDO_PATERNO",
    "APELLIDO_MATERNO",
    "NOMBRES",
    "CURSO",
    "ASIGNATURA",
    "CALIFICACION",
    "ESTADO",
  ];

  let validRuts = 0;
  let invalidRuts = 0;

  const rows: string[] = [];

  for (const student of input.students) {
    const studentFullName = `${student.firstName} ${student.lastName}`.trim();
    const { run, dv, isValid } = parseChileanRunDv(student.rut);

    if (isValid) {
      validRuts++;
    } else {
      invalidRuts++;
      issues.push({
        studentId: student.studentId,
        studentName: studentFullName,
        field: "rut",
        severity: "warning",
        message: student.rut
          ? `RUT inválido (${student.rut}). Formato oficial esperado: 12345678-9.`
          : "Estudiante sin RUT registrado en la plataforma.",
      });
    }

    const { apellidoPaterno, apellidoMaterno, nombres } = splitChileanNames(
      student.firstName,
      student.lastName
    );

    const { formatted: gradeStr, status: gradeStatus } = formatSigeGrade(
      student.gradeNumeric,
      decimalSep
    );

    if (student.gradeNumeric == null) {
      issues.push({
        studentId: student.studentId,
        studentName: studentFullName,
        field: "grade",
        severity: "warning",
        message: "Estudiante sin nota asignada para esta evaluación.",
      });
    }

    const courseLabel = input.courseLevel
      ? `${input.courseLevel} ${input.courseName}`.trim()
      : input.courseName;

    const subjectLabel = input.subjectName || input.evaluationTitle;

    // Sanitize values for CSV semicolon separation
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const row = [
      run || "0",
      dv || "0",
      escapeCsv(apellidoPaterno),
      escapeCsv(apellidoMaterno),
      escapeCsv(nombres),
      escapeCsv(courseLabel),
      escapeCsv(subjectLabel),
      gradeStr,
      gradeStatus,
    ].join(";");

    rows.push(row);
  }

  // Prepend UTF-8 BOM (\uFEFF) for Excel Windows compatibility
  const csvContent = "\uFEFF" + [headers.join(";"), ...rows].join("\r\n");

  const cleanCourse = input.courseName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `SIGE_CALIFICACIONES_${cleanCourse}_${new Date().toISOString().slice(0, 10)}.csv`;

  return {
    success: true,
    filename,
    mimeType: "text/csv;charset=utf-8;",
    content: csvContent,
    rowCount: rows.length,
    validRutsCount: validRuts,
    invalidRutsCount: invalidRuts,
    issues,
  };
}

/**
 * Generates official SIGE CSV for Monthly Student Attendance.
 */
export function generateSigeAsistenciaCsv(
  input: SigeAttendanceExportInput
): SigeExportResult {
  const issues: SigeExportValidationIssue[] = [];

  // SIGE Official Attendance Header
  // RUN;DV;APELLIDO_PATERNO;APELLIDO_MATERNO;NOMBRES;CURSO;MES;DIAS_HABILES;DIAS_ASISTIDOS;PORCENTAJE_ASISTENCIA
  const headers = [
    "RUN",
    "DV",
    "APELLIDO_PATERNO",
    "APELLIDO_MATERNO",
    "NOMBRES",
    "CURSO",
    "MES",
    "DIAS_HABILES",
    "DIAS_ASISTIDOS",
    "PORCENTAJE_ASISTENCIA",
  ];

  let validRuts = 0;
  let invalidRuts = 0;
  const rows: string[] = [];

  for (const student of input.students) {
    const studentFullName = `${student.firstName} ${student.lastName}`.trim();
    const { run, dv, isValid } = parseChileanRunDv(student.rut);

    if (isValid) {
      validRuts++;
    } else {
      invalidRuts++;
      issues.push({
        studentId: student.studentId,
        studentName: studentFullName,
        field: "rut",
        severity: "warning",
        message: student.rut
          ? `RUT inválido (${student.rut}).`
          : "Estudiante sin RUT registrado.",
      });
    }

    const { apellidoPaterno, apellidoMaterno, nombres } = splitChileanNames(
      student.firstName,
      student.lastName
    );

    const attended = Math.max(0, student.attendanceDays ?? input.totalSchoolDays);
    const totalDays = Math.max(1, student.totalDays ?? input.totalSchoolDays);
    const percent = Math.min(100, Math.round((attended / totalDays) * 100));

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const row = [
      run || "0",
      dv || "0",
      escapeCsv(apellidoPaterno),
      escapeCsv(apellidoMaterno),
      escapeCsv(nombres),
      escapeCsv(input.courseName),
      String(input.month),
      String(totalDays),
      String(attended),
      `${percent}%`,
    ].join(";");

    rows.push(row);
  }

  const csvContent = "\uFEFF" + [headers.join(";"), ...rows].join("\r\n");
  const cleanCourse = input.courseName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `SIGE_ASISTENCIA_${cleanCourse}_M${input.month}_${input.academicYear}.csv`;

  return {
    success: true,
    filename,
    mimeType: "text/csv;charset=utf-8;",
    content: csvContent,
    rowCount: rows.length,
    validRutsCount: validRuts,
    invalidRutsCount: invalidRuts,
    issues,
  };
}
