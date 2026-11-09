/**
 * PROFE A+ — Country Pack Types
 * Per Prompt Maestro v18 §169
 * REUSE_MAP #15 (Priority: P2)
 *
 * Defines the type contracts for modular country packaging and localization:
 * - Country pack metadata and lifecycle states
 * - Legal & regulatory compliance bindings (Chile Law 21.719, LFPDPPP, etc.)
 * - Ministerial authority and curricular framework bindings (MINEDUC, SEP, etc.)
 * - Academic calendar structure and grading scale definitions
 * - Educational vocabulary localization (e.g. curso vs grado, apoderado vs tutor)
 * - Regional payment methods and fiscal identifiers (RUT, RFC, etc.)
 * - Country-specific AI routing policies and data sovereignty constraints
 *
 * Sourced from:
 *   §169: Country pack architecture and international localization
 *   SRC08.MOAT.04: Local curriculum as strategic moat
 *   SRC15.RISK.SCALE: Country/curriculum/regulation customization debt control
 *
 * Frozen Architecture Reference: A00V15R1
 */

import type { CurriculumCountryCode } from '../curriculum/curriculum-engine-types';

// ─────────────────────────────────────────────────────────────
// Country Pack Lifecycle & Metadata
// ─────────────────────────────────────────────────────────────

/**
 * Maturity/lifecycle status of a Country Pack.
 */
export type CountryPackStatus =
  | 'DRAFT'         // Under initial specification
  | 'ALPHA'         // Experimental, internal testing
  | 'BETA'          // Limited cohort of pilot schools
  | 'GA'            // Generally available / production ready
  | 'MAINTENANCE'   // Stable, only regulatory updates
  | 'DEPRECATED'    // Superseded or phased out
  ;

/**
 * Standard ISO 3166-1 alpha-2 country codes supported or scheduled.
 */
export type CountryCode = CurriculumCountryCode;

/**
 * Identification of a national fiscal or personal taxpayer ID.
 */
export interface FiscalIdFormat {
  readonly name: string;             // e.g. "RUT" (Chile), "RFC" (México), "DNI" (Perú)
  readonly format_regex: string;     // Validation regex
  readonly requires_verification_digit: boolean;
  readonly placeholder: string;
}

/**
 * Core metadata for a Country Pack.
 */
export interface CountryPackMetadata {
  readonly pack_id: string;
  readonly version: string;
  readonly country_code: CountryCode;
  readonly country_name: string;
  readonly default_locale: string;       // e.g. "es-CL", "es-MX"
  readonly default_timezone: string;     // e.g. "America/Santiago"
  readonly official_currency: string;    // e.g. "CLP", "MXN", "USD"
  readonly fiscal_id: FiscalIdFormat;
  readonly status: CountryPackStatus;
  readonly created_at: string;
  readonly updated_at: string;
}

// ─────────────────────────────────────────────────────────────
// Regulatory & Legal Compliance Binding
// ─────────────────────────────────────────────────────────────

/**
 * Statutory data protection regime enforced in the jurisdiction.
 */
export interface CountryDataProtectionRegime {
  readonly law_identifier: string;       // e.g. "Ley 21.719 (Chile)", "LFPDPPP (México)"
  readonly supervisory_authority: string;// e.g. "Agencia de Protección de Datos Personales"
  readonly statutory_minor_consent_age: number; // e.g. 14 in Chile
  readonly breach_notification_hours: number;  // e.g. 72 hours
  readonly data_sovereignty_mandate: boolean;
  readonly cross_border_transfer_restrictions: boolean;
}

// ─────────────────────────────────────────────────────────────
// Education Authority & Academic Structure
// ─────────────────────────────────────────────────────────────

/**
 * Ministerial authority oversight for public and subsidized education.
 */
export interface MinistryBinding {
  readonly authority_name: string;       // e.g. "MINEDUC (Ministerio de Educación de Chile)"
  readonly regulatory_code?: string;
  readonly official_framework_name: string; // e.g. "Bases Curriculares 2024"
  readonly portal_url?: string;
}

/**
 * Academic calendar system for the country.
 */
export interface AcademicCalendarConfig {
  /** Southern hemisphere (Mar-Dec) vs Northern hemisphere (Aug-Jun) */
  readonly hemisphere_cycle: 'SOUTHERN_MAR_DEC' | 'NORTHERN_AUG_JUN' | 'CUSTOM';
  /** Primary sub-division of the school year */
  readonly period_type: 'SEMESTER' | 'TRIMESTER' | 'BIMESTER';
  readonly default_period_count: 2 | 3 | 4;
  /** Month when academic year normally commences (1-12) */
  readonly school_year_start_month: number;
}

/**
 * Grading scale models across jurisdictions.
 */
export type GradingScale =
  | 'CHILE_NUMERIC_1_TO_7'
  | 'MEXICO_NUMERIC_5_TO_10'
  | 'PERCENTAGE_0_TO_100'
  | 'LETTER_A_TO_F'
  | 'QUALITATIVE_CONCEPTUAL'
  | 'CUSTOM';

/**
 * Country-specific grading scale configuration.
 */
export interface CountryGradingConfig {
  readonly default_scale: GradingScale;
  readonly passing_grade: number;        // e.g. 4.0 in Chile (scale 1.0 - 7.0)
  readonly maximum_grade: number;        // e.g. 7.0
  readonly minimum_grade: number;        // e.g. 1.0
  readonly decimal_precision: number;    // e.g. 1 decimal
  readonly qualitative_labels?: Readonly<Record<string, string>>;
}

// ─────────────────────────────────────────────────────────────
// Educational Vocabulary Localization
// ─────────────────────────────────────────────────────────────

/**
 * Regional localized terminology dictionary for education.
 */
export interface EducationalVocabulary {
  /** Course/Grade representation: "Curso" (CL), "Grado" (MX/CO), "Año" (AR) */
  readonly course_term: string;
  /** Plural: "Cursos", "Grados", "Años" */
  readonly courses_term: string;
  /** Legal guardian: "Apoderado" (CL), "Tutor" (MX), "Padre de familia" (CO) */
  readonly guardian_term: string;
  /** School institution: "Colegio" (CL), "Escuela" (MX), "Institución Educativa" (CO) */
  readonly school_term: string;
  /** Teacher: "Profesor/a" / "Docente" */
  readonly teacher_term: string;
  /** Student: "Estudiante" / "Alumno/a" */
  readonly student_term: string;
  /** Basic / Primary education: "Enseñanza Básica" (CL), "Primaria" (MX) */
  readonly primary_education_term: string;
  /** Secondary / High school education: "Enseñanza Media" (CL), "Secundaria/Preparatoria" (MX) */
  readonly secondary_education_term: string;
}

// ─────────────────────────────────────────────────────────────
// Commercial, Payments & Billing Localization
// ─────────────────────────────────────────────────────────────

/**
 * Local payment provider integration rules for this country pack.
 */
export interface CountryBillingConfig {
  readonly primary_gateway: 'MERCADOPAGO' | 'STRIPE' | 'LOCAL_BANK_TRANSFER';
  readonly supported_currencies: readonly string[];
  readonly handles_local_taxes: boolean;
  readonly tax_percentage: number;       // e.g. 19% IVA in Chile, 16% in Mexico
  readonly local_invoice_format: 'DTE' | 'CFDI' | 'ELECTRONIC_INVOICE' | 'NONE';
}

// ─────────────────────────────────────────────────────────────
// AI Routing & Sovereignty
// ─────────────────────────────────────────────────────────────

/**
 * AI latency and sovereignty routing policy for this country.
 */
export interface CountryAIRoutingPolicy {
  readonly primary_region: string;       // e.g. "southamerica-east1", "us-east4"
  readonly allow_fallback_regions: boolean;
  readonly country_specific_prompts: boolean;
  readonly min_temperature: number;
  readonly max_temperature: number;
}

// ─────────────────────────────────────────────────────────────
// Complete Country Pack Manifest
// ─────────────────────────────────────────────────────────────

/**
 * Root Country Pack manifest bundling all localized dimensions.
 */
export interface CountryPack {
  readonly metadata: CountryPackMetadata;
  readonly data_protection: CountryDataProtectionRegime;
  readonly ministry: MinistryBinding;
  readonly academic_calendar: AcademicCalendarConfig;
  readonly grading: CountryGradingConfig;
  readonly vocabulary: EducationalVocabulary;
  readonly billing: CountryBillingConfig;
  readonly ai_routing: CountryAIRoutingPolicy;
}
