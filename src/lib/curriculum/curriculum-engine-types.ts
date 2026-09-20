/**
 * PROFE A+ — Curriculum Engine Types
 * Per Prompt Maestro v18 §171–172
 * REUSE_MAP #7 (Priority: P1)
 *
 * Defines the type contracts for the Curriculum Engine module:
 * - Learning objectives (OA) and competency framework
 * - Skill and indicator hierarchies
 * - Country/level/subject taxonomies
 * - Curriculum maps and validation
 *
 * Sources:
 *   SRC06.C04: Curriculum engine: OA/objectives, skills, indicators,
 *              level, subject, country, maps, validation before publishing
 *   SRC06.C04.VALUE: Pertinencia pedagógica
 *   SRC08.MOAT.04: Local curriculum (strategic moat)
 *   SRC10.FAIL.07: Curriculum coverage gaps: countries, levels, subjects
 *   SRC15.RISK.SCALE: Country/curriculum/regulation/school-type customization debt
 *
 * Existing DB columns (REUSE):
 *   - question_bank.learning_objective (text)
 *   - reinforcement_suggestions.learning_objective (text)
 *   - monthly_weeks.proposed_objectives (text)
 *   - test_prep_skills.skill (text)
 *
 * Frozen Architecture Reference: A00V15R1
 */

// ─────────────────────────────────────────────────────────────
// Country and Taxonomy (§171)
// ─────────────────────────────────────────────────────────────

/**
 * Supported country codes for curriculum frameworks.
 * Country Pack types (REUSE_MAP#15) will extend this in the future.
 */
export type CurriculumCountryCode =
  | 'CL'   // Chile — MINEDUC Bases Curriculares
  | 'AR'   // Argentina
  | 'CO'   // Colombia
  | 'MX'   // México
  | 'PE'   // Perú
  | 'EC'   // Ecuador
  | 'UY'   // Uruguay
  | 'GENERIC'  // Generic framework (no country-specific OA)
  ;

/**
 * Education level classification.
 */
export type EducationLevel =
  | 'PREESCOLAR'      // Pre-school / Kindergarten
  | 'BASICA_1_4'      // Basic cycle 1 (1°-4° básico)
  | 'BASICA_5_6'      // Basic cycle 2 (5°-6° básico)
  | 'BASICA_7_8'      // Basic cycle 3 (7°-8° básico)
  | 'MEDIA_1_2'       // Secondary cycle 1 (1°-2° medio)
  | 'MEDIA_3_4'       // Secondary cycle 2 (3°-4° medio)
  | 'TECNICO'         // Technical/vocational
  | 'ESPECIAL'        // Special education
  | 'OTRO'            // Other
  ;

/**
 * Subject area classification.
 * Uses broadly recognized categories for LATAM education.
 */
export type SubjectArea =
  | 'LENGUAJE'                  // Language / Spanish
  | 'MATEMATICAS'               // Mathematics
  | 'CIENCIAS_NATURALES'        // Natural Sciences
  | 'HISTORIA_GEOGRAFIA_CS'     // History, Geography, Social Sciences
  | 'INGLES'                    // English
  | 'EDUCACION_FISICA'          // Physical Education
  | 'ARTES_VISUALES'            // Visual Arts
  | 'MUSICA'                    // Music
  | 'TECNOLOGIA'                // Technology
  | 'ORIENTACION'               // Guidance / Orientation
  | 'RELIGION'                  // Religion (where applicable)
  | 'FILOSOFIA'                 // Philosophy
  | 'ELECTIVO'                  // Elective
  | 'TALLER'                    // Workshop
  | 'OTRO'                      // Other
  ;

// ─────────────────────────────────────────────────────────────
// Learning Objectives (OA) Framework (§171)
// ─────────────────────────────────────────────────────────────

/**
 * Learning objective (OA) — the atomic unit of curriculum.
 * Based on MINEDUC Bases Curriculares structure, generalizable to LATAM.
 */
export interface LearningObjective {
  readonly oa_id: string;
  /** Human-readable code (e.g., "OA 5", "OA 12") */
  readonly code: string;
  /** Full text of the learning objective */
  readonly description: string;
  /** Country framework this OA belongs to */
  readonly country: CurriculumCountryCode;
  /** Education level */
  readonly level: EducationLevel;
  /** Subject area */
  readonly subject: SubjectArea;
  /** Unit/axis within the subject (e.g., "Lectura", "Números y operaciones") */
  readonly axis: string;
  /** Skills associated with this OA */
  readonly skills: CurriculumSkill[];
  /** Performance indicators for this OA */
  readonly indicators: PerformanceIndicator[];
  /** Whether this OA is active in the current curriculum version */
  readonly active: boolean;
  /** Curriculum version/year (e.g., "2012", "2018") */
  readonly curriculum_version: string;
  /** Tags for cross-referencing */
  readonly tags: string[];
}

/**
 * Curriculum skill — a competency that can be developed across multiple OAs.
 */
export interface CurriculumSkill {
  readonly skill_id: string;
  readonly name: string;
  readonly description: string;
  /** Skill category (cognitive, procedural, attitudinal) */
  readonly category: SkillCategory;
  /** Bloom's taxonomy level (where applicable) */
  readonly bloom_level?: BloomLevel;
  /** Related OA IDs */
  readonly related_oa_ids: string[];
}

/**
 * Skill category classification.
 */
export type SkillCategory =
  | 'COGNITIVE'       // Thinking, analysis, evaluation
  | 'PROCEDURAL'      // Practical, methodological
  | 'ATTITUDINAL'     // Values, attitudes, dispositions
  | 'TRANSVERSAL'     // Cross-cutting skills
  ;

/**
 * Bloom's taxonomy level for cognitive classification.
 */
export type BloomLevel =
  | 'REMEMBER'        // Recordar
  | 'UNDERSTAND'      // Comprender
  | 'APPLY'           // Aplicar
  | 'ANALYZE'         // Analizar
  | 'EVALUATE'        // Evaluar
  | 'CREATE'          // Crear
  ;

/**
 * Performance indicator — observable, measurable evidence of OA achievement.
 */
export interface PerformanceIndicator {
  readonly indicator_id: string;
  /** Short code (e.g., "I1", "I2") */
  readonly code: string;
  /** Description of what the student should be able to do */
  readonly description: string;
  /** Parent OA ID */
  readonly oa_id: string;
  /** Achievement level this indicator represents */
  readonly achievement_level: AchievementLevel;
}

/**
 * Achievement level for performance indicators.
 */
export type AchievementLevel =
  | 'INITIAL'          // Inicial — beginning to develop
  | 'DEVELOPING'       // En desarrollo — progressing
  | 'ACHIEVED'         // Logrado — meets expectations
  | 'EXCEEDED'         // Destacado — exceeds expectations
  ;

// ─────────────────────────────────────────────────────────────
// Curriculum Map (§172)
// ─────────────────────────────────────────────────────────────

/**
 * Curriculum map — links OAs to time periods for a specific course.
 * This is the teacher's working plan linking curriculum to calendar.
 */
export interface CurriculumMap {
  readonly map_id: string;
  readonly tenant_id: string;
  readonly teacher_id: string;
  readonly course_id: string;
  readonly subject: SubjectArea;
  readonly level: EducationLevel;
  readonly country: CurriculumCountryCode;
  /** Academic year */
  readonly year: number;
  /** Semester/period structure */
  readonly periods: CurriculumPeriod[];
  /** Validation status */
  readonly validation_status: CurriculumValidationStatus;
  /** Whether this map has been published to students/families */
  readonly published: boolean;
  /** SRC06.C04: validation before publishing */
  readonly validated_at?: string;
  readonly validated_by?: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Time period within a curriculum map.
 */
export interface CurriculumPeriod {
  readonly period_id: string;
  readonly name: string;
  readonly period_type: 'SEMESTER' | 'TRIMESTER' | 'BIMESTER' | 'UNIT' | 'CUSTOM';
  readonly start_date: string;
  readonly end_date: string;
  /** Units within this period */
  readonly units: CurriculumUnit[];
}

/**
 * Teaching unit within a period.
 */
export interface CurriculumUnit {
  readonly unit_id: string;
  readonly name: string;
  readonly description: string;
  readonly unit_number: number;
  /** Learning objectives covered in this unit */
  readonly oa_ids: string[];
  /** Expected duration in weeks */
  readonly duration_weeks: number;
  /** Key skills to focus on */
  readonly focus_skills: string[];
  /** Assessment planned for this unit */
  readonly planned_assessments: PlannedAssessment[];
}

/**
 * Planned assessment within a curriculum unit.
 */
export interface PlannedAssessment {
  readonly assessment_type: 'DIAGNOSTIC' | 'FORMATIVE' | 'SUMMATIVE';
  readonly description: string;
  /** OA IDs being assessed */
  readonly target_oa_ids: string[];
  /** Indicator IDs being assessed */
  readonly target_indicator_ids: string[];
  /** Planned date (may be adjusted) */
  readonly planned_date?: string;
}

// ─────────────────────────────────────────────────────────────
// Validation (§172)
// ─────────────────────────────────────────────────────────────

/**
 * Curriculum map validation status.
 * SRC06.C04: validation before publishing.
 */
export type CurriculumValidationStatus =
  | 'DRAFT'              // Not yet validated
  | 'PENDING_REVIEW'     // Submitted for UTP/peer review
  | 'VALIDATED'          // Validated, ready to publish
  | 'REJECTED'           // Rejected with feedback
  | 'PUBLISHED'          // Published and in use
  ;

/**
 * Validation result for a curriculum map.
 */
export interface CurriculumValidationResult {
  readonly map_id: string;
  readonly validated_at: string;
  readonly validator_id: string;
  readonly validator_role: string;
  readonly status: CurriculumValidationStatus;
  /** Coverage analysis */
  readonly coverage: CurriculumCoverage;
  /** Specific issues found */
  readonly issues: CurriculumIssue[];
  /** Comments from validator */
  readonly comments: string;
}

/**
 * Coverage analysis — how well does the map cover the required OAs.
 * SRC10.FAIL.07: Curriculum coverage gaps
 */
export interface CurriculumCoverage {
  /** Total OAs for this subject/level/country */
  readonly total_oa_count: number;
  /** OAs covered in the map */
  readonly covered_oa_count: number;
  /** Coverage percentage */
  readonly coverage_percent: number;
  /** OA IDs not covered */
  readonly uncovered_oa_ids: string[];
  /** OAs covered but with insufficient time allocation */
  readonly insufficient_time_oa_ids: string[];
  /** Whether coverage meets minimum threshold */
  readonly meets_minimum: boolean;
  /** Minimum threshold percentage */
  readonly minimum_threshold_percent: number;
}

/**
 * Specific issue found during curriculum validation.
 */
export interface CurriculumIssue {
  readonly issue_type: CurriculumIssueType;
  readonly severity: 'INFO' | 'WARNING' | 'ERROR';
  readonly description: string;
  /** Affected OA/unit IDs */
  readonly affected_ids: string[];
  /** Suggested fix */
  readonly suggestion?: string;
}

/**
 * Types of curriculum validation issues.
 */
export type CurriculumIssueType =
  | 'OA_NOT_COVERED'              // Required OA missing from map
  | 'INSUFFICIENT_TIME'           // OA allocated too little time
  | 'ASSESSMENT_GAP'             // OA has no planned assessment
  | 'SKILL_IMBALANCE'            // Over-emphasis on one skill category
  | 'INDICATOR_NOT_ASSESSED'     // Indicator has no planned evidence
  | 'PERIOD_OVERLOAD'            // Too many OAs in one period
  | 'PREREQUISITE_ORDER'         // OA sequencing issue
  | 'DUPLICATE_COVERAGE'         // Same OA covered redundantly
  ;

// ─────────────────────────────────────────────────────────────
// Curriculum Alignment
// ─────────────────────────────────────────────────────────────

/**
 * Alignment record linking platform content to curriculum.
 * Used to tag assessments, activities, and resources with OAs.
 */
export interface CurriculumAlignment {
  /** What is being aligned */
  readonly source_type: 'ASSESSMENT' | 'ACTIVITY' | 'RESOURCE' | 'MONTHLY_PLAN' | 'WEEKLY_PLAN';
  readonly source_id: string;
  /** OA IDs this content aligns to */
  readonly oa_ids: string[];
  /** Indicator IDs this content assesses/develops */
  readonly indicator_ids: string[];
  /** Skills this content develops */
  readonly skill_ids: string[];
  /** Alignment confidence (manual = HIGH, AI-suggested = MEDIUM) */
  readonly confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  /** Whether alignment was teacher-verified */
  readonly teacher_verified: boolean;
  /** Who set this alignment */
  readonly aligned_by: string;
  readonly aligned_at: string;
}
