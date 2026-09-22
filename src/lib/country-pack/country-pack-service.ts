/**
 * PROFE A+ — Country Pack Service
 * Per Prompt Maestro v18 §169, REUSE_MAP #15 (Priority: P2)
 *
 * Implements localization and modular country pack operations:
 * - Canonical country pack configurations (Chile, Mexico, Colombia, Peru, Argentina)
 * - Fiscal ID verification (Chilean RUT modulo 11, Mexican RFC/CURP format)
 * - Cross-jurisdictional grade conversion (Chile 1.0–7.0, Mexico 5.0–10.0, Percentage)
 * - Regional educational vocabulary translation
 * - Compliance and ministerial binding retrieval
 *
 * Sources:
 *   §169: Country pack architecture and international localization
 *   SRC08.MOAT.04: Local curriculum as strategic moat
 *   SRC15.RISK.SCALE: Country/curriculum/regulation customization debt control
 */

import type {
  CountryCode,
  CountryPackMetadata,
  CountryGradingConfig,
  MinistryBinding,
  CountryDataProtectionRegime,
} from './country-pack-types';

export interface FullCountryPack {
  readonly metadata: CountryPackMetadata;
  readonly grading: CountryGradingConfig;
  readonly ministry: MinistryBinding;
  readonly data_protection: CountryDataProtectionRegime;
  readonly vocabulary: Record<string, string>;
}

/**
 * Pre-configured canonical country packs.
 * Chile is GA canonical baseline; others are Alpha/Beta frameworks.
 */
export const COUNTRY_PACKS: Record<CountryCode, FullCountryPack> = {
  CL: {
    metadata: {
      pack_id: 'pack_cl_mineduc',
      version: '1.0.0',
      country_code: 'CL',
      country_name: 'Chile',
      default_locale: 'es-CL',
      default_timezone: 'America/Santiago',
      official_currency: 'CLP',
      fiscal_id: {
        name: 'RUT',
        format_regex: '^\\d{1,2}\\.?\\d{3}\\.?\\d{3}-[\\dkK]$',
        requires_verification_digit: true,
        placeholder: '12.345.678-9',
      },
      status: 'GA',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'CHILE_NUMERIC_1_TO_7',
      passing_grade: 4.0,
      maximum_grade: 7.0,
      minimum_grade: 1.0,
      decimal_precision: 1,
      qualitative_labels: {
        '6.0-7.0': 'Muy Bueno',
        '5.0-5.9': 'Bueno',
        '4.0-4.9': 'Suficiente',
        '1.0-3.9': 'Insuficiente',
      },
    },
    ministry: {
      authority_name: 'MINEDUC (Ministerio de Educación de Chile)',
      official_framework_name: 'Bases Curriculares Nacionales',
      portal_url: 'https://www.curriculumnacional.cl',
    },
    data_protection: {
      law_identifier: 'Ley 21.719 sobre Protección de Datos Personales',
      supervisory_authority: 'Agencia de Protección de Datos Personales',
      statutory_minor_consent_age: 14,
      breach_notification_hours: 72,
      data_sovereignty_mandate: true,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Curso',
      grade_level: 'Nivel / Curso',
      guardian: 'Apoderado',
      head_teacher: 'Profesor Jefe',
      school: 'Colegio / Escuela',
      academic_lead: 'Jefe UTP',
      student_id: 'RUT',
    },
  },
  MX: {
    metadata: {
      pack_id: 'pack_mx_sep',
      version: '0.9.0',
      country_code: 'MX',
      country_name: 'México',
      default_locale: 'es-MX',
      default_timezone: 'America/Mexico_City',
      official_currency: 'MXN',
      fiscal_id: {
        name: 'RFC / CURP',
        format_regex: '^[A-Z&Ñ]{3,4}\\d{6}[A-Z0-9]{3}$',
        requires_verification_digit: false,
        placeholder: 'ABCD800101XYZ',
      },
      status: 'BETA',
      created_at: '2026-03-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'MEXICO_NUMERIC_5_TO_10',
      passing_grade: 6.0,
      maximum_grade: 10.0,
      minimum_grade: 5.0,
      decimal_precision: 1,
      qualitative_labels: {
        '9.0-10.0': 'Excelente',
        '8.0-8.9': 'Muy Bien',
        '6.0-7.9': 'Regular / Suficiente',
        '5.0-5.9': 'No Acreditado',
      },
    },
    ministry: {
      authority_name: 'SEP (Secretaría de Educación Pública)',
      official_framework_name: 'Nueva Escuela Mexicana (NEM)',
      portal_url: 'https://www.gob.mx/sep',
    },
    data_protection: {
      law_identifier: 'Ley Federal de Protección de Datos Personales (LFPDPPP)',
      supervisory_authority: 'INAI',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Grupo',
      grade_level: 'Grado',
      guardian: 'Tutor / Padre de Familia',
      head_teacher: 'Tutor de Grupo',
      school: 'Escuela / Plantel',
      academic_lead: 'Coordinador Académico',
      student_id: 'CURP',
    },
  },
  CO: {
    metadata: {
      pack_id: 'pack_co_men',
      version: '0.8.0',
      country_code: 'CO',
      country_name: 'Colombia',
      default_locale: 'es-CO',
      default_timezone: 'America/Bogota',
      official_currency: 'COP',
      fiscal_id: {
        name: 'TI / CC',
        format_regex: '^\\d{7,10}$',
        requires_verification_digit: false,
        placeholder: '1020304050',
      },
      status: 'ALPHA',
      created_at: '2026-04-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'CHILE_NUMERIC_1_TO_7', // Fallback or custom 1.0-5.0
      passing_grade: 3.0,
      maximum_grade: 5.0,
      minimum_grade: 1.0,
      decimal_precision: 1,
    },
    ministry: {
      authority_name: 'MEN (Ministerio de Educación Nacional)',
      official_framework_name: 'Estándares Básicos de Competencias',
    },
    data_protection: {
      law_identifier: 'Ley Estatutaria 1581 de 2012',
      supervisory_authority: 'Superintendencia de Industria y Comercio',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Grupo',
      grade_level: 'Grado',
      guardian: 'Acudiente',
      head_teacher: 'Director de Grupo',
      school: 'Colegio / Institución Educativa',
      academic_lead: 'Coordinador Académico',
      student_id: 'TI',
    },
  },
  PE: {
    metadata: {
      pack_id: 'pack_pe_minedu',
      version: '0.8.0',
      country_code: 'PE',
      country_name: 'Perú',
      default_locale: 'es-PE',
      default_timezone: 'America/Lima',
      official_currency: 'PEN',
      fiscal_id: {
        name: 'DNI',
        format_regex: '^\\d{8}$',
        requires_verification_digit: false,
        placeholder: '12345678',
      },
      status: 'ALPHA',
      created_at: '2026-04-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'CHILE_NUMERIC_1_TO_7',
      passing_grade: 11.0,
      maximum_grade: 20.0,
      minimum_grade: 0.0,
      decimal_precision: 0,
    },
    ministry: {
      authority_name: 'MINEDU (Ministerio de Educación de Perú)',
      official_framework_name: 'Currículo Nacional de la Educación Básica',
    },
    data_protection: {
      law_identifier: 'Ley 29733 de Protección de Datos Personales',
      supervisory_authority: 'Autoridad Nacional de Protección de Datos Personales',
      statutory_minor_consent_age: 14,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Sección',
      grade_level: 'Grado',
      guardian: 'Apoderado',
      head_teacher: 'Tutor',
      school: 'Colegio / I.E.',
      academic_lead: 'Coordinador Pedagógico',
      student_id: 'DNI',
    },
  },
  AR: {
    metadata: {
      pack_id: 'pack_ar_me',
      version: '0.8.0',
      country_code: 'AR',
      country_name: 'Argentina',
      default_locale: 'es-AR',
      default_timezone: 'America/Argentina/Buenos_Aires',
      official_currency: 'ARS',
      fiscal_id: {
        name: 'DNI',
        format_regex: '^\\d{7,8}$',
        requires_verification_digit: false,
        placeholder: '12345678',
      },
      status: 'ALPHA',
      created_at: '2026-04-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'MEXICO_NUMERIC_5_TO_10',
      passing_grade: 6.0,
      maximum_grade: 10.0,
      minimum_grade: 1.0,
      decimal_precision: 1,
    },
    ministry: {
      authority_name: 'Secretaría de Educación de la Nación',
      official_framework_name: 'Núcleos de Aprendizajes Prioritarios (NAP)',
    },
    data_protection: {
      law_identifier: 'Ley 25.326 de Protección de los Datos Personales',
      supervisory_authority: 'Agencia de Acceso a la Información Pública (AAIP)',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'División',
      grade_level: 'Año',
      guardian: 'Adulto Responsable',
      head_teacher: 'Tutor / Preceptor',
      school: 'Escuela / Colegio',
      academic_lead: 'Regente / Vicedirector',
      student_id: 'DNI',
    },
  },
  EC: {
    metadata: {
      pack_id: 'pack_ec_mineduc',
      version: '0.8.0',
      country_code: 'EC',
      country_name: 'Ecuador',
      default_locale: 'es-EC',
      default_timezone: 'America/Guayaquil',
      official_currency: 'USD',
      fiscal_id: {
        name: 'Cédula',
        format_regex: '^\\d{10}$',
        requires_verification_digit: false,
        placeholder: '1710000000',
      },
      status: 'ALPHA',
      created_at: '2026-05-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'MEXICO_NUMERIC_5_TO_10',
      passing_grade: 7.0,
      maximum_grade: 10.0,
      minimum_grade: 1.0,
      decimal_precision: 1,
    },
    ministry: {
      authority_name: 'Ministerio de Educación del Ecuador',
      official_framework_name: 'Currículo Nacional Obligatorio',
    },
    data_protection: {
      law_identifier: 'Ley Orgánica de Protección de Datos Personales (LOPDP)',
      supervisory_authority: 'Superintendencia de Protección de Datos',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Paralelo',
      grade_level: 'Año de Básica / Bachillerato',
      guardian: 'Representante Legal',
      head_teacher: 'Tutor de Aula',
      school: 'Unidad Educativa',
      academic_lead: 'Vicerrector',
      student_id: 'Cédula',
    },
  },
  UY: {
    metadata: {
      pack_id: 'pack_uy_anep',
      version: '0.8.0',
      country_code: 'UY',
      country_name: 'Uruguay',
      default_locale: 'es-UY',
      default_timezone: 'America/Montevideo',
      official_currency: 'UYU',
      fiscal_id: {
        name: 'CI',
        format_regex: '^\\d{7,8}$',
        requires_verification_digit: false,
        placeholder: '12345678',
      },
      status: 'ALPHA',
      created_at: '2026-05-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'MEXICO_NUMERIC_5_TO_10',
      passing_grade: 6.0,
      maximum_grade: 12.0,
      minimum_grade: 1.0,
      decimal_precision: 0,
    },
    ministry: {
      authority_name: 'ANEP (Administración Nacional de Educación Pública)',
      official_framework_name: 'Marco Curricular Nacional',
    },
    data_protection: {
      law_identifier: 'Ley 18.331 de Protección de Datos Personales',
      supervisory_authority: 'URCDP',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Grupo',
      grade_level: 'Año',
      guardian: 'Adulto Responsable',
      head_teacher: 'Profesor Adscripto',
      school: 'Liceo / Escuela',
      academic_lead: 'Subdirector',
      student_id: 'CI',
    },
  },
  GENERIC: {
    metadata: {
      pack_id: 'pack_generic_latam',
      version: '0.8.0',
      country_code: 'GENERIC',
      country_name: 'Latinoamérica Genérico',
      default_locale: 'es-419',
      default_timezone: 'UTC',
      official_currency: 'USD',
      fiscal_id: {
        name: 'ID',
        format_regex: '^[a-zA-Z0-9_-]{5,20}$',
        requires_verification_digit: false,
        placeholder: 'ID12345',
      },
      status: 'ALPHA',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-09-20T00:00:00Z',
    },
    grading: {
      default_scale: 'PERCENTAGE_0_TO_100',
      passing_grade: 60.0,
      maximum_grade: 100.0,
      minimum_grade: 0.0,
      decimal_precision: 1,
    },
    ministry: {
      authority_name: 'Ministerio de Educación Regional',
      official_framework_name: 'Marco Curricular Estándar',
    },
    data_protection: {
      law_identifier: 'Marco Estándar de Protección de Datos',
      supervisory_authority: 'Autoridad de Control de Datos',
      statutory_minor_consent_age: 18,
      breach_notification_hours: 72,
      data_sovereignty_mandate: false,
      cross_border_transfer_restrictions: true,
    },
    vocabulary: {
      course: 'Curso',
      grade_level: 'Grado',
      guardian: 'Apoderado / Tutor',
      head_teacher: 'Profesor Titular',
      school: 'Institución Educativa',
      academic_lead: 'Coordinador Académico',
      student_id: 'ID',
    },
  },
};

/**
 * Retrieves full country pack configuration by country code.
 */
export function getCountryPack(countryCode: CountryCode = 'CL'): FullCountryPack {
  const pack = COUNTRY_PACKS[countryCode];
  if (!pack) {
    throw new Error(`Country pack for '${countryCode}' is not supported.`);
  }
  return pack;
}

/**
 * Resolves full country pack configuration with safe fallback to Chile (CL).
 */
export function resolveCountryPack(countryCode?: string): FullCountryPack {
  if (!countryCode || !(countryCode in COUNTRY_PACKS)) {
    return COUNTRY_PACKS.CL;
  }
  return COUNTRY_PACKS[countryCode as CountryCode];
}

/**
 * Validates Chilean RUT with verification digit modulo 11 algorithm.
 */
export function validateChileanRUT(rutString: string): boolean {
  if (!rutString || typeof rutString !== 'string') return false;

  // Clean dots, hyphens and whitespace
  const clean = rutString.replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 8 || clean.length > 9) return false;

  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);

  if (!/^\d+$/.test(body)) return false;

  let sum = 0;
  let multiplier = 2;

  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body.charAt(i), 10) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }

  const remainder = 11 - (sum % 11);
  let expectedDv = '';
  if (remainder === 11) {
    expectedDv = '0';
  } else if (remainder === 10) {
    expectedDv = 'K';
  } else {
    expectedDv = remainder.toString();
  }

  return dv === expectedDv;
}

/**
 * Validates fiscal ID according to country pack rules.
 */
export function validateFiscalId(idValue: string, countryCode: CountryCode = 'CL'): boolean {
  if (countryCode === 'CL') {
    return validateChileanRUT(idValue);
  }

  const pack = getCountryPack(countryCode);
  const regex = new RegExp(pack.metadata.fiscal_id.format_regex);
  return regex.test(idValue.trim());
}

/**
 * Converts a numeric grade between country grading scales.
 * Supported: CL (1.0 - 7.0), MX (5.0 - 10.0), PERCENT (0 - 100).
 */
export function convertGrade(
  grade: number,
  fromCountry: CountryCode,
  toCountry: CountryCode
): number {
  if (fromCountry === toCountry) return grade;

  // Normalize input grade to percentage 0.0 - 100.0
  let percentage: number;
  if (fromCountry === 'CL') {
    // 1.0 = 0%, 4.0 = 60%, 7.0 = 100% (Chile standard linear piece-wise or standard min/max)
    // Standard linear scale: (grade - 1.0) / (7.0 - 1.0) * 100
    percentage = Math.max(0, Math.min(100, ((grade - 1.0) / 6.0) * 100));
  } else if (fromCountry === 'MX') {
    // 5.0 = 0%, 10.0 = 100%
    percentage = Math.max(0, Math.min(100, ((grade - 5.0) / 5.0) * 100));
  } else {
    // default percentage
    percentage = Math.max(0, Math.min(100, grade));
  }

  // Convert percentage to destination scale
  if (toCountry === 'CL') {
    const clGrade = 1.0 + (percentage / 100) * 6.0;
    return Math.round(clGrade * 10) / 10;
  }

  if (toCountry === 'MX') {
    const mxGrade = 5.0 + (percentage / 100) * 5.0;
    return Math.round(mxGrade * 10) / 10;
  }

  return Math.round(percentage * 10) / 10;
}

/**
 * Retrieves localized educational vocabulary for a country.
 */
export function getLocalizedVocabulary(countryCode: CountryCode = 'CL'): Record<string, string> {
  const pack = getCountryPack(countryCode);
  return { ...pack.vocabulary };
}
