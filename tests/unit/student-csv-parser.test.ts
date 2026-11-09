import { describe, it, expect } from "vitest";
import {
  parseCsvMatrix,
  detectDelimiter,
  guessFieldFromHeader,
  detectColumnMapping,
  applyMappingToRows,
  parseStudentCsv,
  generateStudentCsvTemplate,
  normalizeKey,
} from "@/lib/csv/student-csv-parser";

describe("P1-01A — Student CSV Parser Unit Tests", () => {
  describe("Delimiter & BOM Handling", () => {
    it("should parse comma-delimited CSV", () => {
      const csv = "Nombre,Apellido,Notas\nMartina,G.,Lectura\nMateo,R.,Matemática";
      const { rows, delimiter } = parseCsvMatrix(csv);
      expect(delimiter).toBe(",");
      expect(rows.length).toBe(3);
      expect(rows[0]).toEqual(["Nombre", "Apellido", "Notas"]);
      expect(rows[1]).toEqual(["Martina", "G.", "Lectura"]);
      expect(rows[2]).toEqual(["Mateo", "R.", "Matemática"]);
    });

    it("should detect and parse semicolon-delimited CSV (Excel Spanish format)", () => {
      const csv = "Nombre;Apellido;Telefono\nLucas;P.;+56911223344\nSofia;M.;+56999887766";
      const { rows, delimiter } = parseCsvMatrix(csv);
      expect(delimiter).toBe(";");
      expect(rows.length).toBe(3);
      expect(rows[1]).toEqual(["Lucas", "P.", "+56911223344"]);
    });

    it("should strip UTF-8 BOM if present", () => {
      const csv = "\uFEFFNombre,Apellido\nVicente,L.";
      const { rows } = parseCsvMatrix(csv);
      expect(rows[0][0]).toBe("Nombre");
      expect(rows[1][0]).toBe("Vicente");
    });

    it("should handle CRLF (Windows) and LF (Unix) line endings seamlessly", () => {
      const csvCRLF = "Nombre,Apellido\r\nAna,B.\r\nBenjamín,C.";
      const { rows } = parseCsvMatrix(csvCRLF);
      expect(rows.length).toBe(3);
      expect(rows[1]).toEqual(["Ana", "B."]);
      expect(rows[2]).toEqual(["Benjamín", "C."]);
    });
  });

  describe("Quotes, Escaping, and Blank Lines", () => {
    it("should preserve commas inside quoted fields", () => {
      const csv = 'Nombre,Notas\nMartina,"Lectura comprensiva, necesita apoyo en fluidez"';
      const { rows } = parseCsvMatrix(csv);
      expect(rows.length).toBe(2);
      expect(rows[1][1]).toBe("Lectura comprensiva, necesita apoyo en fluidez");
    });

    it("should preserve semicolons inside quoted fields in semicolon-delimited files", () => {
      const csv = 'Nombre;Observacion\nFelipe;"Horario: lun; mie; vie"';
      const { rows, delimiter } = parseCsvMatrix(csv);
      expect(delimiter).toBe(";");
      expect(rows[1][1]).toBe("Horario: lun; mie; vie");
    });

    it('should handle escaped double quotes ("")', () => {
      const csv = 'Nombre,Notas\nCamila,"El profesor dijo: ""Excelente desempeño"""';
      const { rows } = parseCsvMatrix(csv);
      expect(rows[1][1]).toBe('El profesor dijo: "Excelente desempeño"');
    });

    it("should ignore empty and blank lines", () => {
      const csv = "Nombre,Apellido\n\n\nMartina,G.\n   \nMateo,R.\n\n";
      const { rows } = parseCsvMatrix(csv);
      expect(rows.length).toBe(3);
      expect(rows[1][0]).toBe("Martina");
      expect(rows[2][0]).toBe("Mateo");
    });
  });

  describe("Column Mapping and Heuristics", () => {
    it("should auto-detect standard header variations", () => {
      expect(guessFieldFromHeader("Nombre")).toBe("first_name");
      expect(guessFieldFromHeader("NOMBRES")).toBe("first_name");
      expect(guessFieldFromHeader("Primer Nombre")).toBe("first_name");
      expect(guessFieldFromHeader("Estudiante")).toBe("first_name");
      expect(guessFieldFromHeader("Alumno")).toBe("first_name");

      expect(guessFieldFromHeader("Apellido")).toBe("last_name");
      expect(guessFieldFromHeader("Apellidos")).toBe("last_name");
      expect(guessFieldFromHeader("Apellido Paterno")).toBe("last_name");
      expect(guessFieldFromHeader("Inicial")).toBe("last_name");

      expect(guessFieldFromHeader("Apoderado")).toBe("guardian_name");
      expect(guessFieldFromHeader("Tutor")).toBe("guardian_name");
      expect(guessFieldFromHeader("Nombre Apoderado")).toBe("guardian_name");

      expect(guessFieldFromHeader("Telefono")).toBe("guardian_phone");
      expect(guessFieldFromHeader("Teléfono")).toBe("guardian_phone");
      expect(guessFieldFromHeader("Celular")).toBe("guardian_phone");
      expect(guessFieldFromHeader("WhatsApp")).toBe("guardian_phone");
      expect(guessFieldFromHeader("Móvil")).toBe("guardian_phone");

      expect(guessFieldFromHeader("Parentesco")).toBe("guardian_relationship");
      expect(guessFieldFromHeader("Relación")).toBe("guardian_relationship");

      expect(guessFieldFromHeader("Notas")).toBe("notes");
      expect(guessFieldFromHeader("Observación")).toBe("notes");
      expect(guessFieldFromHeader("Observaciones")).toBe("notes");
    });

    it("should avoid duplicate column assignments in detectColumnMapping", () => {
      const headers = ["Nombre", "Nombres", "Apoderado", "Fono", "Observaciones"];
      const mapping = detectColumnMapping(headers);

      // "Nombre" takes first_name, "Nombres" shouldn't duplicate it
      expect(mapping["Nombre"]).toBe("first_name");
      expect(mapping["Nombres"]).toBeNull();
      expect(mapping["Apoderado"]).toBe("guardian_name");
      expect(mapping["Fono"]).toBe("guardian_phone");
      expect(mapping["Observaciones"]).toBe("notes");
    });
  });

  describe("Row Validation, Normalization and Duplicate Detection", () => {
    it("should flag rows missing first_name as ERROR and unselect them", () => {
      const headers = ["Nombre", "Apellido"];
      const rawRows = [
        ["", "G."],
        ["   ", "P."],
        ["Daniela", "M."],
      ];
      const mapping = { Nombre: "first_name" as const, Apellido: "last_name" as const };

      const parsed = applyMappingToRows(headers, rawRows, mapping);
      expect(parsed.length).toBe(3);

      expect(parsed[0].status).toBe("ERROR");
      expect(parsed[0].selected).toBe(false);
      expect(parsed[0].issues[0]).toContain("Falta el nombre");

      expect(parsed[1].status).toBe("ERROR");
      expect(parsed[1].selected).toBe(false);

      expect(parsed[2].status).toBe("VALID");
      expect(parsed[2].selected).toBe(true);
    });

    it("should normalize valid Chilean phone numbers", () => {
      const headers = ["Nombre", "Celular"];
      const rawRows = [
        ["Martina", "+56 9 1234 5678"],
        ["Mateo", "987654321"],
        ["Sofía", "56911223344"],
      ];
      const mapping = { Nombre: "first_name" as const, Celular: "guardian_phone" as const };

      const parsed = applyMappingToRows(headers, rawRows, mapping);
      expect(parsed[0].guardian_phone).toBe("56912345678");
      expect(parsed[1].guardian_phone).toBe("56987654321");
      expect(parsed[2].guardian_phone).toBe("56911223344");
      expect(parsed[0].status).toBe("VALID");
    });

    it("should mark invalid phone numbers as WARNING but preserve row selection", () => {
      const headers = ["Nombre", "Celular"];
      const rawRows = [["Martina", "123"]]; // too short
      const mapping = { Nombre: "first_name" as const, Celular: "guardian_phone" as const };

      const parsed = applyMappingToRows(headers, rawRows, mapping);
      expect(parsed[0].status).toBe("WARNING");
      expect(parsed[0].issues[0]).toContain("Teléfono apoderado");
      expect(parsed[0].selected).toBe(true); // Teacher can still import
    });

    it("should detect duplicate candidates matching existing course roster", () => {
      const existing = [{ first_name: "Carlos", last_name: "Muñoz" }];
      const headers = ["Nombre", "Apellido"];
      const rawRows = [
        ["Carlos", "Muñoz"],
        ["carlos", "munoz"], // accent & case variation
        ["Camila", "Soto"],
      ];
      const mapping = { Nombre: "first_name" as const, Apellido: "last_name" as const };

      const parsed = applyMappingToRows(headers, rawRows, mapping, existing);
      expect(parsed[0].status).toBe("DUPLICATE");
      expect(parsed[0].selected).toBe(false);
      expect(parsed[0].duplicateDetails).toContain("ya existente");

      expect(parsed[1].status).toBe("DUPLICATE");
      expect(parsed[1].selected).toBe(false);

      expect(parsed[2].status).toBe("VALID");
      expect(parsed[2].selected).toBe(true);
    });

    it("should detect intra-file duplicates", () => {
      const headers = ["Nombre", "Apellido"];
      const rawRows = [
        ["Martina", "González"],
        ["Lucas", "Pérez"],
        ["Martina", "González"], // duplicate of row 2
      ];
      const mapping = { Nombre: "first_name" as const, Apellido: "last_name" as const };

      const parsed = applyMappingToRows(headers, rawRows, mapping);
      expect(parsed[0].status).toBe("VALID");
      expect(parsed[1].status).toBe("VALID");
      expect(parsed[2].status).toBe("DUPLICATE");
      expect(parsed[2].duplicateDetails).toContain("fila 2");
      expect(parsed[2].selected).toBe(false);
    });
  });

  describe("High-Level Pipeline & Template", () => {
    it("should enforce maximum row limit guard in parseStudentCsv", () => {
      const headers = "Nombre,Apellido\n";
      const rows = Array.from({ length: 600 }, (_, i) => `Alumno${i},A.\n`).join("");
      const result = parseStudentCsv(headers + rows, { maxRows: 500 });
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain("superando el límite máximo de 500 filas");
    });

    it("should generate a downloadable template with UTF-8 BOM", () => {
      const template = generateStudentCsvTemplate();
      expect(template.charCodeAt(0)).toBe(0xFEFF);
      expect(template).toContain("Nombre,Apellido,Apoderado,Telefono,Parentesco,Notas");
    });

    it("should return clean normalized keys for accents and case", () => {
      expect(normalizeKey("  Agustín  ")).toBe("agustin");
      expect(normalizeKey("González")).toBe("gonzalez");
      expect(normalizeKey("ÁÉÍÓÚñ")).toBe("aeioun");
    });
  });
});
