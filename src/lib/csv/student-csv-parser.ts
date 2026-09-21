/**
 * PROFE A+ — Student CSV Parser & Validator
 * P1-01A: Bulk Student CSV Import (Excel / Google Sheets compatible)
 *
 * Implements:
 * - RFC 4180 compliant CSV parsing in pure TypeScript (zero external dependencies)
 * - Automatic delimiter detection (comma `,` vs semicolon `;` typical of Spanish Excel exports)
 * - UTF-8 BOM stripping (\uFEFF)
 * - CRLF and LF line terminator support
 * - Quoted fields, escaped quotes (""), and multiline-safe parsing
 * - Heuristic column mapping auto-detection
 * - Student record validation and duplicate candidate detection
 * - Standard template generation with UTF-8 BOM
 */

import { normalizePhoneNumber } from "@/lib/communications/phone-utils";

export type StudentImportField =
  | "first_name"
  | "last_name"
  | "guardian_name"
  | "guardian_phone"
  | "guardian_relationship"
  | "notes";

export const IMPORTABLE_FIELDS: { key: StudentImportField; label: string; required: boolean; description: string }[] = [
  { key: "first_name", label: "Nombres", required: true, description: "Nombre de pila del estudiante (obligatorio)" },
  { key: "last_name", label: "Apellidos / Inicial", required: false, description: "Apellido o inicial del estudiante (Ley 21.719)" },
  { key: "guardian_name", label: "Nombre Apoderado", required: false, description: "Nombre del adulto responsable" },
  { key: "guardian_phone", label: "Teléfono Apoderado", required: false, description: "Móvil WhatsApp (+56 9...)" },
  { key: "guardian_relationship", label: "Parentesco", required: false, description: "Ej: Mamá, Papá, Apoderado" },
  { key: "notes", label: "Notas / Observaciones", required: false, description: "Observaciones pedagógicas iniciales" },
];

export type ColumnMapping = Record<string, StudentImportField | null>;

export type RowStatus = "VALID" | "WARNING" | "ERROR" | "DUPLICATE";

export interface ParsedStudentRow {
  rowNumber: number;
  first_name: string;
  last_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_phone_formatted: string | null;
  guardian_relationship: string | null;
  notes: string | null;
  status: RowStatus;
  issues: string[];
  selected: boolean;
  duplicateDetails?: string;
}

export interface CsvParseResult {
  delimiter: string;
  headers: string[];
  rawRows: string[][];
  suggestedMapping: ColumnMapping;
  errors: string[];
}

/**
 * Detects whether the content uses comma `,` or semicolon `;` as delimiter.
 */
export function detectDelimiter(firstLine: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;

  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (char === ",") commas++;
      if (char === ";") semicolons++;
    }
  }

  return semicolons > commas ? ";" : ",";
}

/**
 * Parses raw CSV string into matrix of strings [row][col], respecting RFC 4180 rules.
 */
export function parseCsvMatrix(content: string, delimiterOverride?: "," | ";"): { rows: string[][]; delimiter: "," | ";" } {
  if (!content) return { rows: [], delimiter: "," };

  // Strip UTF-8 BOM if present
  let cleanContent = content;
  if (cleanContent.charCodeAt(0) === 0xfeff) {
    cleanContent = cleanContent.slice(1);
  }

  // Find first non-empty line to detect delimiter
  const lines = cleanContent.split(/\r\n|\r|\n/);
  const firstNonEmpty = lines.find((l) => l.trim().length > 0) || "";
  const delimiter = delimiterOverride || detectDelimiter(firstNonEmpty);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;

  while (i < cleanContent.length) {
    const char = cleanContent[i];

    if (inQuotes) {
      if (char === '"') {
        // Check for escaped double quote ("")
        if (i + 1 < cleanContent.length && cleanContent[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        } else {
          // Closing quote
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        currentField += char;
        i++;
        continue;
      }
    }

    // Not inside quotes
    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (char === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
      i++;
      continue;
    }

    if (char === "\r" || char === "\n") {
      // Check CRLF
      if (char === "\r" && i + 1 < cleanContent.length && cleanContent[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentField.trim());
      currentField = "";

      // Only push non-empty rows
      const hasContent = currentRow.some((f) => f.length > 0);
      if (hasContent) {
        rows.push(currentRow);
      }
      currentRow = [];
      i++;
      continue;
    }

    currentField += char;
    i++;
  }

  // Push final field/row if content remained
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow);
    }
  }

  return { rows, delimiter };
}

/**
 * Heuristically identifies which target field matches a given CSV column header.
 */
export function guessFieldFromHeader(header: string): StudentImportField | null {
  const norm = header
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  // 1. First name
  if (
    /^(nombre|nombres|primer nombre|alumno|estudiante|nombre estudiante|nombre alumno|first_?name|firstname|name)$/.test(
      norm
    )
  ) {
    return "first_name";
  }

  // 2. Last name
  if (
    /^(apellido|apellidos|apellido paterno|apellido materno|inicial|inicial apellido|last_?name|lastname|surname)$/.test(
      norm
    )
  ) {
    return "last_name";
  }

  // 3. Guardian phone
  if (
    /^(telefono|celular|movil|fono|whatsapp|telefono apoderado|celular apoderado|fono apoderado|phone|mobile)$/.test(
      norm
    )
  ) {
    return "guardian_phone";
  }

  // 4. Guardian name
  if (
    /^(apoderado|nombre apoderado|tutor|nombre tutor|padre|madre|familiar|guardian|parent)$/.test(
      norm
    )
  ) {
    return "guardian_name";
  }

  // 5. Guardian relationship
  if (
    /^(parentesco|relacion|vinculo|relacion apoderado|relationship)$/.test(
      norm
    )
  ) {
    return "guardian_relationship";
  }

  // 6. Notes
  if (
    /^(nota|notas|observacion|observaciones|comentario|comentarios|antecedentes|notes|comments)$/.test(
      norm
    )
  ) {
    return "notes";
  }

  return null;
}

/**
 * Produces an initial column mapping from header list, ensuring no duplicate targets.
 */
export function detectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const assignedFields = new Set<StudentImportField>();

  for (const header of headers) {
    const guessed = guessFieldFromHeader(header);
    if (guessed && !assignedFields.has(guessed)) {
      mapping[header] = guessed;
      assignedFields.add(guessed);
    } else {
      mapping[header] = null;
    }
  }

  return mapping;
}

/**
 * Normalizes text for comparison (case-insensitive, accents stripped).
 */
export function normalizeKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Transforms raw CSV rows into parsed, validated student records based on mapping.
 */
export function applyMappingToRows(
  headers: string[],
  rawRows: string[][],
  mapping: ColumnMapping,
  existingStudents: { first_name: string; last_name: string | null }[] = []
): ParsedStudentRow[] {
  // Build lookup index: header index -> target field
  const indexToField = new Map<number, StudentImportField>();
  headers.forEach((h, idx) => {
    const target = mapping[h];
    if (target) {
      indexToField.set(idx, target);
    }
  });

  // Track existing student keys (normalized "first_name|last_name")
  const existingSet = new Set<string>();
  existingStudents.forEach((s) => {
    const fn = normalizeKey(s.first_name);
    const ln = s.last_name ? normalizeKey(s.last_name) : "";
    existingSet.add(`${fn}|${ln}`);
    // Also track first_name alone for single-name courses
    existingSet.add(`${fn}|`);
  });

  // Track occurrences within the CSV file for intra-file duplicate detection
  const seenInFile = new Map<string, number>();

  const result: ParsedStudentRow[] = [];

  rawRows.forEach((row, rowIdx) => {
    const rowNumber = rowIdx + 2; // 1-based, +1 for header row
    const studentData: Record<StudentImportField, string | null> = {
      first_name: null,
      last_name: null,
      guardian_name: null,
      guardian_phone: null,
      guardian_relationship: null,
      notes: null,
    };

    row.forEach((cell, colIdx) => {
      const field = indexToField.get(colIdx);
      if (field) {
        studentData[field] = cell.trim() || null;
      }
    });

    const issues: string[] = [];
    let status: RowStatus = "VALID";
    let duplicateDetails: string | undefined;

    // 1. Validate required first_name
    const rawFirstName = studentData.first_name?.trim();
    if (!rawFirstName) {
      issues.push("Falta el nombre del estudiante (campo obligatorio).");
      status = "ERROR";
    }

    // 2. Validate field lengths
    if (rawFirstName && rawFirstName.length > 100) {
      issues.push("El nombre excede el límite de 100 caracteres.");
      status = "ERROR";
    }

    const rawLastName = studentData.last_name?.trim() || null;
    if (rawLastName && rawLastName.length > 100) {
      issues.push("El apellido excede el límite de 100 caracteres.");
      status = "ERROR";
    }

    const rawNotes = studentData.notes?.trim() || null;
    if (rawNotes && rawNotes.length > 500) {
      issues.push("Las notas exceden el límite de 500 caracteres.");
      status = "WARNING";
    }

    // 3. Validate and normalize phone if present
    let normalizedPhone: string | null = null;
    let formattedPhone: string | null = null;

    if (studentData.guardian_phone) {
      const phoneRes = normalizePhoneNumber(studentData.guardian_phone, "CL");
      if (phoneRes.valid) {
        normalizedPhone = phoneRes.normalized;
        formattedPhone = phoneRes.formatted;
      } else {
        issues.push(`Teléfono apoderado: ${phoneRes.error || "formato inválido"}.`);
        if (status !== "ERROR") {
          status = "WARNING";
        }
      }
    }

    // 4. Check for duplicates
    if (rawFirstName) {
      const normFn = normalizeKey(rawFirstName);
      const normLn = rawLastName ? normalizeKey(rawLastName) : "";
      const matchKey = `${normFn}|${normLn}`;

      // A. Check against existing roster
      if (existingSet.has(matchKey) || (normLn === "" && existingSet.has(`${normFn}|`))) {
        status = "DUPLICATE";
        duplicateDetails = `Coincide con un estudiante ya existente en el curso (${rawFirstName} ${rawLastName || ""}).`;
        issues.push(duplicateDetails);
      }

      // B. Check intra-file duplicates
      const priorRow = seenInFile.get(matchKey);
      if (priorRow !== undefined) {
        status = "DUPLICATE";
        duplicateDetails = `Posible duplicado con la fila ${priorRow} de este archivo.`;
        issues.push(duplicateDetails);
      } else {
        seenInFile.set(matchKey, rowNumber);
      }
    }

    // Select row by default if VALID or WARNING (allow teacher to import warnings), uncheck if ERROR or DUPLICATE
    const selected = status === "VALID" || status === "WARNING";

    result.push({
      rowNumber,
      first_name: rawFirstName || "",
      last_name: rawLastName,
      guardian_name: studentData.guardian_name?.trim() || null,
      guardian_phone: normalizedPhone,
      guardian_phone_formatted: formattedPhone || studentData.guardian_phone,
      guardian_relationship: studentData.guardian_relationship?.trim() || "apoderado",
      notes: rawNotes,
      status,
      issues,
      selected,
      duplicateDetails,
    });
  });

  return result;
}

/**
 * Full parsing pipeline: takes raw CSV text and returns structured analysis and suggested mapping.
 */
export function parseStudentCsv(
  content: string,
  options?: { maxRows?: number; delimiter?: "," | ";" }
): CsvParseResult {
  const maxRows = options?.maxRows ?? 500;
  const errors: string[] = [];

  if (!content || !content.trim()) {
    return {
      delimiter: ",",
      headers: [],
      rawRows: [],
      suggestedMapping: {},
      errors: ["El archivo CSV está vacío."],
    };
  }

  const { rows, delimiter } = parseCsvMatrix(content, options?.delimiter);

  if (rows.length === 0) {
    return {
      delimiter,
      headers: [],
      rawRows: [],
      suggestedMapping: {},
      errors: ["No se encontraron datos en el archivo."],
    };
  }

  const headers = rows[0].map((h) => h.trim());
  const rawRows = rows.slice(1);

  if (headers.length === 0 || headers.every((h) => h.length === 0)) {
    errors.push("La primera fila no contiene encabezados válidos.");
  }

  if (rawRows.length > maxRows) {
    errors.push(
      `El archivo contiene ${rawRows.length} filas, superando el límite máximo de ${maxRows} filas por importación.`
    );
  }

  const suggestedMapping = detectColumnMapping(headers);

  return {
    delimiter,
    headers,
    rawRows: rawRows.slice(0, maxRows),
    suggestedMapping,
    errors,
  };
}

/**
 * Generates downloadable standard CSV template with UTF-8 BOM for Spanish Excel compatibility.
 */
export function generateStudentCsvTemplate(): string {
  const bom = "\uFEFF";
  const header = "Nombre,Apellido,Apoderado,Telefono,Parentesco,Notas\r\n";
  const exampleRow1 = "Martina,G.,Carlos González,+56912345678,Papá,Dificultad inicial en lectura\r\n";
  const exampleRow2 = "Mateo,R.,Valeria Rojas,+56987654321,Mamá,Excelente participación oral\r\n";
  return bom + header + exampleRow1 + exampleRow2;
}
