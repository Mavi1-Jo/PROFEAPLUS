import "server-only";

export const SAFE_PUBLIC_PII_REDACTION_ERROR = "No pudimos sanitizar este texto de forma segura.";

export class PrivatePiiRedactionError extends Error {
  constructor(message: string = SAFE_PUBLIC_PII_REDACTION_ERROR) {
    super(message);
    this.name = "PrivatePiiRedactionError";
  }
}

export type RosterStudentAlias = {
  realName: string;
  safeAlias: string;
};

export type PrivatePiiRedactionInput = {
  text: string;
  rosterAliases?: RosterStudentAlias[];
  options?: {
    redactNames?: boolean;
    redactRut?: boolean;
    redactEmail?: boolean;
    redactPhone?: boolean;
    redactAddress?: boolean;
    redactBirthDate?: boolean;
  };
};

export type PrivatePiiRedactionResult = {
  sanitizedText: string;
  redactedCount: number;
  detectedCategories: string[];
  byteLength: number;
};

export function redactPrivatePii(input: PrivatePiiRedactionInput): PrivatePiiRedactionResult {
  if (!input || typeof input.text !== "string") {
    throw new PrivatePiiRedactionError(SAFE_PUBLIC_PII_REDACTION_ERROR);
  }

  const rawText = input.text;
  if (rawText.length === 0) {
    throw new PrivatePiiRedactionError(SAFE_PUBLIC_PII_REDACTION_ERROR);
  }

  let sanitized = rawText;
  let totalRedacted = 0;
  const categoriesSet = new Set<string>();

  const opts = {
    redactRut: input.options?.redactRut ?? true,
    redactEmail: input.options?.redactEmail ?? true,
    redactPhone: input.options?.redactPhone ?? true,
    redactNames: input.options?.redactNames ?? true,
    redactAddress: input.options?.redactAddress ?? true,
    redactBirthDate: input.options?.redactBirthDate ?? true,
  };

  try {
    // 1. Roster Student Alias replacement (Replaces real names with safe aliases)
    if (input.rosterAliases && input.rosterAliases.length > 0) {
      for (const ra of input.rosterAliases) {
        if (ra.realName && ra.realName.trim().length > 2) {
          const escName = ra.realName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const nameRegex = new RegExp(`\\b${escName}\\b`, "gi");
          const matches = sanitized.match(nameRegex);
          if (matches && matches.length > 0) {
            totalRedacted += matches.length;
            categoriesSet.add("ROSTER_NAME_ALIAS");
            sanitized = sanitized.replace(nameRegex, ra.safeAlias);
          }
        }
      }
    }

    // 2. Chilean RUT pattern (e.g. 12.345.678-9, 12345678-K, 9.876.543-2)
    if (opts.redactRut) {
      const rutRegex = /\b\d{1,2}(?:\.\d{3}){2}-[\dkK]\b|\b\d{7,8}-[\dkK]\b/g;
      const rutMatches = sanitized.match(rutRegex);
      if (rutMatches && rutMatches.length > 0) {
        totalRedacted += rutMatches.length;
        categoriesSet.add("RUT");
        sanitized = sanitized.replace(rutRegex, "[RUT_REDACTADO]");
      }
    }

    // 3. Email pattern
    if (opts.redactEmail) {
      const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
      const emailMatches = sanitized.match(emailRegex);
      if (emailMatches && emailMatches.length > 0) {
        totalRedacted += emailMatches.length;
        categoriesSet.add("EMAIL");
        sanitized = sanitized.replace(emailRegex, "[EMAIL_REDACTADO]");
      }
    }

    // 4. Phone pattern (e.g. +56912345678, +56 9 1234 5678, 912345678, 221234567)
    if (opts.redactPhone) {
      const phoneRegex = /\b(?:\+?56\s*)?(?:9\s*\d{8}|9\s*\d{4}\s*\d{4}|[2-9]\s*\d{3}\s*\d{4})\b/g;
      const phoneMatches = sanitized.match(phoneRegex);
      if (phoneMatches && phoneMatches.length > 0) {
        totalRedacted += phoneMatches.length;
        categoriesSet.add("TELEFONO");
        sanitized = sanitized.replace(phoneRegex, "[TELEFONO_REDACTADO]");
      }
    }

    // 5. Address pattern (e.g. Av. Providencia 1234, Calle Los Alerces #45, Pasaje Las Rosas 32)
    if (opts.redactAddress) {
      const addressRegex = /\b(?:Av\.|Avenida|Calle|Pasaje|Pje\.)\s+[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+\s+(?:#|N°|No\.)?\s*\d+\b/gi;
      const addressMatches = sanitized.match(addressRegex);
      if (addressMatches && addressMatches.length > 0) {
        totalRedacted += addressMatches.length;
        categoriesSet.add("DIRECCION");
        sanitized = sanitized.replace(addressRegex, "[DIRECCION_REDACTADA]");
      }
    }

    // 6. Explicit Birth Date pattern (e.g., Fecha de nacimiento: 12/05/2012, Nacido el 15-08-2010)
    if (opts.redactBirthDate) {
      const birthDateRegex = /\b(?:Fecha de nacimiento|Nacido el|Nacida el):\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/gi;
      const birthMatches = sanitized.match(birthDateRegex);
      if (birthMatches && birthMatches.length > 0) {
        totalRedacted += birthMatches.length;
        categoriesSet.add("FECHA_NACIMIENTO");
        sanitized = sanitized.replace(birthDateRegex, "[FECHA_NACIMIENTO_REDACTADA]");
      }
    }

    // 7. Student Name pattern with headers (e.g., Alumno: Juan Pérez, Estudiante: María González)
    if (opts.redactNames) {
      const nameHeaderRegex = /\b(Alumno|Alumna|Estudiante|Nombre|Student):\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ]+){1,3})/gi;
      const nameMatches = sanitized.match(nameHeaderRegex);
      if (nameMatches && nameMatches.length > 0) {
        totalRedacted += nameMatches.length;
        categoriesSet.add("NOMBRE_ESTUDIANTE");
        sanitized = sanitized.replace(nameHeaderRegex, "$1: [NOMBRE_ESTUDIANTE]");
      }

      const teacherHeaderRegex = /\b(Apoderado|Apoderada|Docente|Profesor|Profesora|Mamá|Papá|Tutor|Tutora):\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ]+){1,3})/gi;
      const tMatches = sanitized.match(teacherHeaderRegex);
      if (tMatches && tMatches.length > 0) {
        totalRedacted += tMatches.length;
        categoriesSet.add("NOMBRE_APODERADO_DOCENTE");
        sanitized = sanitized.replace(teacherHeaderRegex, "$1: [NOMBRE_REDACTADO]");
      }
    }

    return {
      sanitizedText: sanitized,
      redactedCount: totalRedacted,
      detectedCategories: Array.from(categoriesSet).sort(),
      byteLength: Buffer.byteLength(sanitized, "utf8"),
    };
  } catch (err) {
    if (err instanceof PrivatePiiRedactionError) {
      throw err;
    }
    throw new PrivatePiiRedactionError(SAFE_PUBLIC_PII_REDACTION_ERROR);
  }
}

/**
 * Residual safety scan performed after all redactions.
 * Re-scans the text for residual PII, sensitive category indicators, Base64 strings,
 * data URLs, local paths, or signed URLs.
 */
export type ResidualScanResult = {
  passed: boolean;
  residualSensitiveCount: number;
  residualRawIdentifierCount: number;
  residualRosterNameCount: number;
  residualBase64Count: number;
  findings: string[];
};

export function performResidualSafetyScan(text: string, rosterRealNames: string[] = []): ResidualScanResult {
  const findings: string[] = [];

  // Check residual Chilean RUT
  const rutMatches = text.match(/\b\d{1,2}(?:\.\d{3}){2}-[\dkK]\b|\b\d{7,8}-[\dkK]\b/g);
  if (rutMatches && rutMatches.length > 0) {
    findings.push(`RUT residual: ${rutMatches.length}`);
  }

  // Check residual Email
  const emailMatches = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g);
  if (emailMatches && emailMatches.length > 0) {
    findings.push(`Email residual: ${emailMatches.length}`);
  }

  // Check residual Phone
  const phoneMatches = text.match(/\b(?:\+?56\s?9?\s?|09\s?)\d{4}\s?\d{4}\b/g);
  if (phoneMatches && phoneMatches.length > 0) {
    findings.push(`Teléfono residual: ${phoneMatches.length}`);
  }

  // Check residual Roster Names
  let residualRosterCount = 0;
  for (const rName of rosterRealNames) {
    if (rName && rName.trim().length > 2) {
      const esc = rName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rMatches = text.match(new RegExp(`\\b${esc}\\b`, "gi"));
      if (rMatches && rMatches.length > 0) {
        residualRosterCount += rMatches.length;
        findings.push(`Nombre de lista residual: ${rName}`);
      }
    }
  }

  // Check Base64 strings (> 60 chars) or Data URLs
  let residualBase64Count = 0;
  if (/data:image\/[a-zA-Z]+;base64,/i.test(text) || /data:application\/pdf;base64,/i.test(text)) {
    residualBase64Count++;
    findings.push("Data URL detectado");
  }
  const longBase64Regex = /\b[A-Za-z0-9+/]{80,}={0,2}\b/g;
  const base64Matches = text.match(longBase64Regex);
  if (base64Matches && base64Matches.length > 0) {
    residualBase64Count += base64Matches.length;
    findings.push(`Base64 largo residual: ${base64Matches.length}`);
  }

  // Check local file paths or signed URLs
  if (/[C-Z]:\\[Users|Temp|Windows]+/i.test(text) || /\/home\/[a-z0-9_-]+/i.test(text) || /storage\/v1\/object\/sign/i.test(text)) {
    findings.push("Ruta local o URL firmada detectada");
  }

  const rawIdentifierCount = (rutMatches?.length || 0) + (emailMatches?.length || 0) + (phoneMatches?.length || 0);

  return {
    passed: findings.length === 0,
    residualSensitiveCount: findings.length,
    residualRawIdentifierCount: rawIdentifierCount,
    residualRosterNameCount: residualRosterCount,
    residualBase64Count: residualBase64Count,
    findings,
  };
}
