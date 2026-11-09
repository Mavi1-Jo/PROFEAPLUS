/**
 * PROFE A+ — Bulk Grade CSV Parser & Validator
 * P1-01B: Bulk Grade CSV Import (Excel / Google Sheets compatible)
 *
 * Implements:
 * - RFC 4180 parsing reusing P1-01A delimiter autodetection & matrix parser
 * - Chilean canonical scale (1.0 - 7.0), comma & period decimals, concepts (MB, B, S, I, Aprobado, Reprobado), Ausente
 * - Strict rejection of deferred states (Justificado, Eximido, Pendiente, No entregado, raw scores > 7, percentages)
 * - Deterministic HYBRID_ID_FIRST_THEN_EXACT_NAME_FAIL_CLOSED matching against evaluation roster
 * - In-file duplicate detection (ID+ID, name+name, ID+name collision)
 * - Reimport detection with visible warning diff (Nota existente X -> nueva nota Y)
 * - Evaluation roster template generator with UTF-8 BOM
 */

import { detectDelimiter, parseCsvMatrix } from "./student-csv-parser";

export type GradeField = "student_id" | "first_name" | "last_name" | "grade";

export const IMPORTABLE_GRADE_FIELDS: { key: GradeField; label: string; required: boolean; description: string }[] = [
  { key: "student_id", label: "ID Alumno", required: false, description: "Identificador único del estudiante (recomendado)" },
  { key: "first_name", label: "Nombre", required: true, description: "Nombre de pila del estudiante" },
  { key: "last_name", label: "Apellido", required: false, description: "Apellido del estudiante" },
  { key: "grade", label: "Nota / Calificación", required: true, description: "Nota (1.0 a 7.0), concepto (MB, B, S, I) o Ausente" },
];

export type GradeColumnMapping = Record<string, GradeField | null>;

export type GradeRowStatus = "VALID" | "WARNING" | "ERROR" | "AMBIGUOUS" | "NOT_FOUND" | "DUPLICATE";

export interface EvaluationRosterStudent {
  id: string; // evaluation_students.id
  studentId: string; // students.id
  firstName: string;
  lastName: string | null;
  attendanceStatus?: string;
  submissionStatus?: string;
  gradingStatus?: string;
  existingGradeNumeric?: number | null;
  existingGradeText?: string | null;
  existingStatus?: string | null;
}

export interface ParsedGradeRow {
  rowNumber: number;
  rawStudentId: string | null;
  rawFirstName: string | null;
  rawLastName: string | null;
  rawGrade: string;

  // Normalized matching
  matchedStudentId: string | null;
  matchedStudentName: string | null;
  matchMethod: "STUDENT_ID" | "EXACT_NAME" | "NONE";

  // Normalized grade
  gradeNumeric: number | null;
  gradeText: string | null;
  isAbsent: boolean;
  normalizedGradeDisplay: string;

  // Reimport diff
  existingGradeDisplay: string | null;
  isReimport: boolean;

  // State & issues
  status: GradeRowStatus;
  issues: string[];
  selected: boolean;
  duplicateDetails?: string;
}

export interface GradeCsvParseResult {
  delimiter: string;
  headers: string[];
  rawRows: string[][];
  suggestedMapping: GradeColumnMapping;
  rows: ParsedGradeRow[];
  summary: {
    total: number;
    valid: number;
    warnings: number;
    errors: number;
    ambiguous: number;
    notFound: number;
    duplicates: number;
    selected: number;
    reimportCount: number;
  };
}

/**
 * Normalizes text for matching: trim, lowercase, accent folding (NFD), whitespace collapse.
 */
export function normalizeStudentName(name: string): string {
  if (!name) return "";
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Parses and validates an input grade according to the P1-01B contract:
 * - 1.0 to 7.0 (period or comma decimal)
 * - MB, B, S, I, Aprobado, Reprobado
 * - Ausente
 * - Rejects with clear message: Justificado, Eximido, Pendiente, No entregado, %, > 7.0, < 1.0.
 */
export function parseGradeValue(raw: string): {
  valid: boolean;
  gradeNumeric: number | null;
  gradeText: string | null;
  isAbsent: boolean;
  display: string;
  issue?: string;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: "", issue: "Calificación vacía" };
  }

  const upper = trimmed.toUpperCase();

  // 1. Ausente
  if (upper === "AUSENTE" || upper === "AUS") {
    return { valid: true, gradeNumeric: null, gradeText: null, isAbsent: true, display: "Ausente" };
  }

  // 2. Explicit deferred/unsupported inputs
  if (upper.includes("%")) {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Porcentajes no soportados (escala canónica 1.0 a 7.0)" };
  }
  if (upper === "JUSTIFICADO" || upper === "JUSTIFICADA") {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Estado 'Justificado' no soportado en importador de notas" };
  }
  if (upper === "EXIMIDO" || upper === "EXIMIDA") {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Estado 'Eximido' no soportado en importación masiva" };
  }
  if (upper === "PENDIENTE") {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Estado 'Pendiente' no es una calificación" };
  }
  if (upper === "NO ENTREGADO" || upper === "NO ENTREGO" || upper === "NO ENTREGÓ") {
    return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Estado 'No entregado' no soportado en importador de notas" };
  }

  // 3. Textual concepts (MB, B, S, I, Aprobado, Reprobado)
  if (upper === "MB" || upper === "MUY BUENO" || upper === "MUY BUENA") {
    return { valid: true, gradeNumeric: null, gradeText: "MB", isAbsent: false, display: "MB" };
  }
  if (upper === "B" || upper === "BUENO" || upper === "BUENA") {
    return { valid: true, gradeNumeric: null, gradeText: "B", isAbsent: false, display: "B" };
  }
  if (upper === "S" || upper === "SUFICIENTE") {
    return { valid: true, gradeNumeric: null, gradeText: "S", isAbsent: false, display: "S" };
  }
  if (upper === "I" || upper === "INSUFICIENTE") {
    return { valid: true, gradeNumeric: null, gradeText: "I", isAbsent: false, display: "I" };
  }
  if (upper === "APROBADO" || upper === "APROBADA") {
    return { valid: true, gradeNumeric: null, gradeText: "Aprobado", isAbsent: false, display: "Aprobado" };
  }
  if (upper === "REPROBADO" || upper === "REPROBADA") {
    return { valid: true, gradeNumeric: null, gradeText: "Reprobado", isAbsent: false, display: "Reprobado" };
  }

  // 4. Numeric grade (1.0 to 7.0, period or comma)
  const normalizedDecimal = trimmed.replace(",", ".");
  if (/^[0-9]+(\.[0-9]+)?$/.test(normalizedDecimal)) {
    const num = parseFloat(normalizedDecimal);
    if (isNaN(num)) {
      return { valid: false, gradeNumeric: null, gradeText: null, isAbsent: false, display: trimmed, issue: "Número inválido" };
    }
    if (num < 1.0 || num > 7.0) {
      return {
        valid: false,
        gradeNumeric: null,
        gradeText: null,
        isAbsent: false,
        display: trimmed,
        issue: `Nota ${trimmed} fuera de rango. Debe estar entre 1.0 y 7.0`,
      };
    }
    // Round to 2 decimals
    const rounded = Math.round(num * 100) / 100;
    const formattedDisplay = rounded.toFixed(1) === rounded.toFixed(2).replace(/0$/, "") ? rounded.toFixed(1) : rounded.toFixed(2);
    return {
      valid: true,
      gradeNumeric: rounded,
      gradeText: null,
      isAbsent: false,
      display: formattedDisplay,
    };
  }

  return {
    valid: false,
    gradeNumeric: null,
    gradeText: null,
    isAbsent: false,
    display: trimmed,
    issue: `Calificación '${trimmed}' no reconocida`,
  };
}

/**
 * Heuristically guesses column mapping for a grade CSV.
 */
export function guessGradeColumnMapping(headers: string[]): GradeColumnMapping {
  const mapping: GradeColumnMapping = {};
  const assigned = new Set<GradeField>();

  for (const header of headers) {
    const norm = normalizeStudentName(header).replace(/[^a-z0-9]/g, "");

    // 1. student_id
    if (!assigned.has("student_id") && (norm.includes("idalumno") || norm.includes("idestudiante") || norm.includes("studentid") || norm === "id" || norm === "uuid")) {
      mapping[header] = "student_id";
      assigned.add("student_id");
      continue;
    }

    // 2. grade
    if (!assigned.has("grade") && (norm.includes("nota") || norm.includes("calificacion") || norm.includes("grade") || norm.includes("score") || norm.includes("resultado"))) {
      mapping[header] = "grade";
      assigned.add("grade");
      continue;
    }

    // 3. last_name
    if (!assigned.has("last_name") && (norm.includes("apellido") || norm.includes("lastname") || norm.includes("surname"))) {
      mapping[header] = "last_name";
      assigned.add("last_name");
      continue;
    }

    // 4. first_name
    if (!assigned.has("first_name") && (norm.includes("nombre") || norm.includes("firstname") || norm.includes("alumno") || norm.includes("estudiante"))) {
      mapping[header] = "first_name";
      assigned.add("first_name");
      continue;
    }

    mapping[header] = null;
  }

  return mapping;
}

/**
 * Parses a CSV string, aligns columns according to mapping, matches students against roster,
 * validates grades, detects duplicates and existing grade replacements.
 */
export function parseGradeCsv(
  content: string,
  roster: EvaluationRosterStudent[],
  customMapping?: GradeColumnMapping
): GradeCsvParseResult {
  const { rows: rawRows, delimiter } = parseCsvMatrix(content);

  if (rawRows.length === 0) {
    return {
      delimiter,
      headers: [],
      rawRows: [],
      suggestedMapping: {},
      rows: [],
      summary: { total: 0, valid: 0, warnings: 0, errors: 0, ambiguous: 0, notFound: 0, duplicates: 0, selected: 0, reimportCount: 0 },
    };
  }

  const headers = rawRows[0];
  const dataRows = rawRows.slice(1);
  const mapping = customMapping || guessGradeColumnMapping(headers);

  // Invert mapping for quick index lookup
  const fieldIndices: Partial<Record<GradeField, number>> = {};
  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const field = mapping[headers[colIdx]];
    if (field) {
      fieldIndices[field] = colIdx;
    }
  }

  // Pre-index roster for matching
  const rosterById = new Map<string, EvaluationRosterStudent>();
  const rosterByName = new Map<string, EvaluationRosterStudent[]>();

  for (const s of roster) {
    rosterById.set(s.studentId, s);

    const fullName = normalizeStudentName(`${s.firstName} ${s.lastName || ""}`);
    const nameList = rosterByName.get(fullName) || [];
    nameList.push(s);
    rosterByName.set(fullName, nameList);

    // Also index reverse "lastName firstName" if lastName exists
    if (s.lastName) {
      const revName = normalizeStudentName(`${s.lastName} ${s.firstName}`);
      if (revName !== fullName) {
        const revList = rosterByName.get(revName) || [];
        revList.push(s);
        rosterByName.set(revName, revList);
      }
    }
  }

  const parsedRows: ParsedGradeRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowNumber = i + 2; // 1-indexed including header

    const rawStudentId = fieldIndices.student_id !== undefined ? (row[fieldIndices.student_id] || "").trim() || null : null;
    const rawFirstName = fieldIndices.first_name !== undefined ? (row[fieldIndices.first_name] || "").trim() || null : null;
    const rawLastName = fieldIndices.last_name !== undefined ? (row[fieldIndices.last_name] || "").trim() || null : null;
    const rawGrade = fieldIndices.grade !== undefined ? (row[fieldIndices.grade] || "").trim() : "";

    const issues: string[] = [];

    // 1. Grade parsing
    const gradeResult = parseGradeValue(rawGrade);
    if (!gradeResult.valid && gradeResult.issue) {
      issues.push(gradeResult.issue);
    }

    // 2. Student matching
    let matchedStudent: EvaluationRosterStudent | null = null;
    let matchMethod: "STUDENT_ID" | "EXACT_NAME" | "NONE" = "NONE";
    let rowStatus: GradeRowStatus = "VALID";

    if (rawStudentId) {
      // Try ID match first
      const found = rosterById.get(rawStudentId);
      if (found) {
        matchedStudent = found;
        matchMethod = "STUDENT_ID";
      } else {
        issues.push("El ID de alumno no pertenece a la nómina de esta evaluación");
        rowStatus = "ERROR";
      }
    }

    if (!matchedStudent && rowStatus !== "ERROR") {
      // Fallback: Name matching
      const combinedName = normalizeStudentName(`${rawFirstName || ""} ${rawLastName || ""}`);
      if (combinedName) {
        const candidates = rosterByName.get(combinedName) || [];
        if (candidates.length === 1) {
          matchedStudent = candidates[0];
          matchMethod = "EXACT_NAME";
        } else if (candidates.length > 1) {
          issues.push(`Múltiples alumnos coinciden con '${rawFirstName} ${rawLastName || ""}'`);
          rowStatus = "AMBIGUOUS";
        } else {
          issues.push(`Alumno '${rawFirstName} ${rawLastName || ""}' no encontrado en la nómina`);
          rowStatus = "NOT_FOUND";
        }
      } else {
        issues.push("Fila sin identificación de estudiante (se requiere ID o Nombre)");
        rowStatus = "ERROR";
      }
    }

    // 3. Existing grade check (Reimport)
    let isReimport = false;
    let existingGradeDisplay: string | null = null;

    if (matchedStudent) {
      if (matchedStudent.existingGradeNumeric != null) {
        existingGradeDisplay = String(matchedStudent.existingGradeNumeric);
        isReimport = true;
      } else if (matchedStudent.existingGradeText) {
        existingGradeDisplay = matchedStudent.existingGradeText;
        isReimport = true;
      } else if (matchedStudent.existingStatus === "absent") {
        existingGradeDisplay = "Ausente";
        isReimport = true;
      }
    }

    if (!gradeResult.valid && rowStatus === "VALID") {
      rowStatus = "ERROR";
    }

    if (rowStatus === "VALID" && isReimport) {
      rowStatus = "WARNING";
      issues.push(`Reemplazará la nota existente (${existingGradeDisplay}) por (${gradeResult.display})`);
    }

    parsedRows.push({
      rowNumber,
      rawStudentId,
      rawFirstName,
      rawLastName,
      rawGrade,
      matchedStudentId: matchedStudent?.studentId || null,
      matchedStudentName: matchedStudent ? `${matchedStudent.firstName} ${matchedStudent.lastName || ""}`.trim() : null,
      matchMethod,
      gradeNumeric: gradeResult.gradeNumeric,
      gradeText: gradeResult.gradeText,
      isAbsent: gradeResult.isAbsent,
      normalizedGradeDisplay: gradeResult.display,
      existingGradeDisplay,
      isReimport,
      status: rowStatus,
      issues,
      selected: rowStatus === "VALID" || rowStatus === "WARNING",
    });
  }

  // 4. Duplicate Student Detection across the CSV
  const studentCount = new Map<string, number[]>();
  for (let idx = 0; idx < parsedRows.length; idx++) {
    const sId = parsedRows[idx].matchedStudentId;
    if (sId) {
      const list = studentCount.get(sId) || [];
      list.push(idx);
      studentCount.set(sId, list);
    }
  }

  for (const [, indices] of studentCount.entries()) {
    if (indices.length > 1) {
      for (const idx of indices) {
        parsedRows[idx].status = "DUPLICATE";
        parsedRows[idx].duplicateDetails = "El estudiante aparece duplicado en el archivo";
        parsedRows[idx].issues.unshift("DUPLICATE_ROW: Estudiante repetido en varias filas del archivo");
        parsedRows[idx].selected = false;
      }
    }
  }

  // 5. Summary calculation
  let validCount = 0;
  let warningsCount = 0;
  let errorsCount = 0;
  let ambiguousCount = 0;
  let notFoundCount = 0;
  let duplicatesCount = 0;
  let selectedCount = 0;
  let reimportCount = 0;

  for (const r of parsedRows) {
    if (r.status === "VALID") validCount++;
    if (r.status === "WARNING") warningsCount++;
    if (r.status === "ERROR") errorsCount++;
    if (r.status === "AMBIGUOUS") ambiguousCount++;
    if (r.status === "NOT_FOUND") notFoundCount++;
    if (r.status === "DUPLICATE") duplicatesCount++;
    if (r.selected) selectedCount++;
    if (r.isReimport) reimportCount++;
  }

  return {
    delimiter,
    headers,
    rawRows,
    suggestedMapping: mapping,
    rows: parsedRows,
    summary: {
      total: parsedRows.length,
      valid: validCount,
      warnings: warningsCount,
      errors: errorsCount,
      ambiguous: ambiguousCount,
      notFound: notFoundCount,
      duplicates: duplicatesCount,
      selected: selectedCount,
      reimportCount,
    },
  };
}

/**
 * Generates an RFC 4180 CSV template prepended with UTF-8 BOM, populated with the evaluation roster.
 */
export function generateGradeCsvTemplate(
  evaluationTitle: string,
  roster: Array<{ studentId: string; firstName: string; lastName: string | null }>
): string {
  const headers = ["ID Alumno (No modificar)", "Nombre", "Apellido", "Nota"];

  function escapeField(field: string): string {
    if (field.includes(",") || field.includes('"') || field.includes("\n") || field.includes("\r")) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  }

  const lines: string[] = [];
  lines.push(headers.map(escapeField).join(","));

  for (const student of roster) {
    lines.push(
      [
        student.studentId,
        student.firstName,
        student.lastName || "",
        "", // Empty grade for teacher to fill
      ]
        .map(escapeField)
        .join(",")
    );
  }

  // Prepend UTF-8 BOM for Excel compatibility
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
