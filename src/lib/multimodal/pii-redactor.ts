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
      const addressRegex = /\b(?:Av\.|Avenida|Calle|Pasaje|Pje\.|Camino|Psje\.)\s+[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+?\s+(?:#|N°|No\.)?\s*\d+\b|\b(?:[Vv]ive\s+en|[Dd]omicilio:?|[Dd]irecci(?:ó|o)n:?)\s+(?:[A-ZÁÉÍÓÚÑ][A-Za-záéíóúñ]+\s+){1,3}(?:#|N°)?\s*\d{1,5}\b/gi;
      const addressMatches = sanitized.match(addressRegex);
      if (addressMatches && addressMatches.length > 0) {
        totalRedacted += addressMatches.length;
        categoriesSet.add("DIRECCION");
        sanitized = sanitized.replace(addressRegex, "[DIRECCION_REDACTADA]");
      }
    }

    // 6. Explicit Birth Date pattern (e.g., Fecha de nacimiento: 12/05/2012, Nacido el 15-08-2010)
    if (opts.redactBirthDate) {
      const birthDateRegex = /\b(?:Fecha de nacimiento|Nacido el|Nacida el|Naci(?:ó|o) el|Cumple a(?:ñ|n)os el)\s*:?\s*(?:\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+de\s+[A-Za-záéíóúñ]+(?:\s+de\s+\d{4})?)/gi;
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

      // 7b. Untagged non-roster human names in contextual personal prose
      const WB_START = `(?:^|[\\s.,;:!?¿¡\\(\\)\\[\\]])`;
      const WB_END = `(?:$|[\\s.,;:!?\\(\\)\\[\\]])`;
      const PARTICLES = `(?:[Dd]e\\s+la|[Dd]e\\s+los|[Dd]e\\s+las|[Dd]e|[Dd]el|y)`;
      const NAME_SPAN = `(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+|[A-ZÁÉÍÓÚÑ]{2,})(?:\\s+(?:${PARTICLES}|[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+|[A-ZÁÉÍÓÚÑ]{2,})){1,4}`;

      const isPureCurricularContext = (fullText: string): boolean => {
        const hasCurricularCue = /\b(?:estudiaremos|analizaremos|leeremos|revisaremos|veremos|abordará|tratará\s+sobre|discutiremos|aprenderemos|obra\s+de|poema\s+de|texto\s+de|fragmento\s+de|biografía\s+de|poeta|autor|autora|escrito\s+de|Revolución|Guerra|Imperio|Sistema|América|Océano|Cordillera|Vía|Edad|Siglo)\b/i.test(
          fullText
        );
        const hasPrivateCue = /\b(?:asistencia|hijo|hija|apoderad|apoyo|entrevista|secretaría|reunión\s+con|conversé\s+con|hablé\s+con|le\s+escribí\s+a|conducta|médic|coordinar|jefe)\b/i.test(
          fullText
        );
        return hasCurricularCue && !hasPrivateCue;
      };

      // (i) Interaction / communication prefix cues (case-insensitive cue with case-sensitive name)
      const interactionPrefixRegex = new RegExp(
        `(${WB_START})((?:(?:[Dd]urante\\s+la\\s+reunión|[Aa]yer|[Hh]oy|[Ee]sta\\s+mañana)\\s+)?(?:[Mm]e\\s+reuní\\s+con|[Nn]os\\s+reunimos\\s+con|[Ss]e\\s+reunió\\s+con|[Rr]eunión\\s+con|[Rr]eunirme\\s+con|[Rr]eunirnos\\s+con|[Cc]onversé\\s+con|[Cc]onversamos\\s+con|[Cc]onversar\\s+con|[Hh]ablé(?:\\s+esta\\s+mañana)?\\s+con|[Hh]ablamos\\s+con|[Hh]ablar\\s+con|[Cc]ontacté\\s+a|[Cc]ontactamos\\s+a|[Cc]ontactar\\s+a|[Ll]e\\s+escribí\\s+a|[Ll]es\\s+escribí\\s+a|[Ee]scribí\\s+a|[Ll]lamé\\s+a|[Ll]lamamos\\s+a|[Ee]ntrevisté\\s+a|[Ss]e\\s+entrevistó\\s+a|[Ee]ntrevistar\\s+a|[Cc]itó\\s+a|[Cc]itamos\\s+a|[Ee]valuó\\s+a))\\s+(${NAME_SPAN})(${WB_END})`,
        "g"
      );
      sanitized = sanitized.replace(interactionPrefixRegex, (_match, wb1, prefix, _name, wb2) => {
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}${prefix} [NOMBRE_REDACTADO]${wb2}`;
      });

      // (ii) Attribution prefix cues
      const attributionPrefixRegex = new RegExp(
        `(${WB_START})([Ss]egún\\s+comentó|[Ss]egún\\s+informó|[Ss]egún\\s+señaló|[Ss]egún\\s+indicó)\\s+(${NAME_SPAN})(${WB_END})`,
        "g"
      );
      sanitized = sanitized.replace(attributionPrefixRegex, (_match, wb1, prefix, _name, wb2) => {
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}${prefix} [NOMBRE_REDACTADO]${wb2}`;
      });

      // (iii) Role/relationship prefix cues
      const rolePrefixRegex = new RegExp(
        `(${WB_START})([Ee]l\\s+alumno|[Ll]a\\s+alumna|[Ee]l\\s+estudiante|[Ll]a\\s+estudiante|[Ee]l\\s+profesor(?:\\s+jefe)?|[Ll]a\\s+profesora(?:\\s+jefe)?|[Ee]l\\s+docente|[Ll]a\\s+docente|[Ll]a\\s+señora|[Ee]l\\s+señor|[Ll]a\\s+abuela|[Ee]l\\s+abuelo|[Ll]a\\s+tía|[Ee]l\\s+tío|[Ee]l\\s+tutor(?:\\s+legal)?|[Ll]a\\s+tutora(?:\\s+legal)?|[Ss]u\\s+apoderado|[Ss]u\\s+apoderada|[Ee]l\\s+apoderado|[Ll]a\\s+apoderada|[Ll]a\\s+mamá\\s+de|[Ee]l\\s+papá\\s+de|[Ll]a\\s+madre\\s+de|[Ee]l\\s+padre\\s+de|[Ll]os\\s+padres\\s+de)\\s+(${NAME_SPAN})(${WB_END})`,
        "g"
      );
      sanitized = sanitized.replace(rolePrefixRegex, (_match, wb1, prefix, name, wb2) => {
        if (isPureCurricularContext(sanitized)) return _match;
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}${prefix} [NOMBRE_REDACTADO]${wb2}`;
      });

      // (iv) Accompaniment prefix cues
      const accompanimentPrefixRegex = new RegExp(
        `(${WB_START})([Jj]unto\\s+a|[Aa]compañado\\s+por|[Aa]compañada\\s+por|[Aa]compañados\\s+por)\\s+(${NAME_SPAN})(${WB_END})`,
        "g"
      );
      sanitized = sanitized.replace(accompanimentPrefixRegex, (_match, wb1, prefix, name, wb2) => {
        if (isPureCurricularContext(sanitized)) return _match;
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}${prefix} [NOMBRE_REDACTADO]${wb2}`;
      });

      // (v) Lowercase name following strong communication cue
      const lowerInteractionRegex = new RegExp(
        `(${WB_START})((?:(?:ayer|hoy)\\s+)?(?:conversé\\s+con|conversar\\s+con|hablé\\s+con|hablar\\s+con|reunión\\s+con|se\\s+reunió\\s+con|junto\\s+a|acompañado\\s+por|acompañada\\s+por|contacté\\s+a|escribí\\s+a|le\\s+escribí\\s+a|la\\s+mamá\\s+de|el\\s+papá\\s+de|la\\s+madre\\s+de|el\\s+padre\\s+de))\\s+([a-záéíóúñ]+(?:\\s+(?:de\\s+la|de\\s+los|de\\s+las|de|del|y|[a-záéíóúñ]+)){1,3})(${WB_END})`,
        "gi"
      );
      sanitized = sanitized.replace(lowerInteractionRegex, (_match, wb1, prefix, _name, wb2) => {
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}${prefix} [NOMBRE_REDACTADO]${wb2}`;
      });

      // (vi) Suffix action cues in private context
      const suffixActionRegex = new RegExp(
        `(${WB_START})(${NAME_SPAN})\\s+(necesita\\s+apoyo|comentó|informó|entregó|llegó(?:\\s+acompañado|\\s+acompañada)?|presentó|asistió|faltó|pidió|solicitó|revisó|respondió|participó|señaló|indicó|manifestó)(${WB_END})`,
        "g"
      );
      sanitized = sanitized.replace(suffixActionRegex, (_match, wb1, name, suffix, wb2) => {
        if (isPureCurricularContext(sanitized)) return _match;
        totalRedacted++;
        categoriesSet.add("NOMBRE_NO_ETIQUETADO");
        return `${wb1}[NOMBRE_REDACTADO] ${suffix}${wb2}`;
      });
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
  residualUntaggedNameCount: number;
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

  // Check residual untagged private names in sensitive interaction contexts
  let residualUntaggedNameCount = 0;
  const WB_START = `(?:^|[\\s.,;:!?¿¡\\(\\)\\[\\]])`;
  const WB_END = `(?:$|[\\s.,;:!?\\(\\)\\[\\]])`;
  const PARTICLES = `(?:[Dd]e\\s+la|[Dd]e\\s+los|[Dd]e\\s+las|[Dd]e|[Dd]el|y)`;
  const NAME_SPAN = `(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+|[A-ZÁÉÍÓÚÑ]{2,})(?:\\s+(?:${PARTICLES}|[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+|[A-ZÁÉÍÓÚÑ]{2,})){1,4}`;
  const residualPrivateContextRegex = new RegExp(
    `(${WB_START})(?:(?:durante\\s+la\\s+reunión|ayer|hoy|esta\\s+mañana)\\s+)?(?:me\\s+reuní\\s+con|nos\\s+reunimos\\s+con|se\\s+reunió\\s+con|reunión\\s+con|conversé\\s+con|conversamos\\s+con|hablé\\s+con|hablamos\\s+con|contacté\\s+a|le\\s+escribí\\s+a|la\\s+mamá\\s+de|el\\s+papá\\s+de|la\\s+madre\\s+de|el\\s+padre\\s+de|el\\s+apoderado|la\\s+apoderada)\\s+(${NAME_SPAN})(${WB_END})`,
    "gi"
  );
  const untaggedMatches = text.match(residualPrivateContextRegex);
  if (untaggedMatches && untaggedMatches.length > 0) {
    residualUntaggedNameCount += untaggedMatches.length;
    findings.push(`Nombre privado no etiquetado residual: ${untaggedMatches.length}`);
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
    residualUntaggedNameCount: residualUntaggedNameCount,
    residualBase64Count: residualBase64Count,
    findings,
  };
}
