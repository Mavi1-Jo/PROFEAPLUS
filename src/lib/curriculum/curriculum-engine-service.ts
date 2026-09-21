/**
 * PROFE A+ — Curriculum Engine Runtime Service
 * Per Prompt Maestro v18 §171–172, SRC06.C04, SRC08.MOAT.04, SRC10.FAIL.07
 *
 * Implements:
 * - Curricular coverage analysis and gap identification
 * - Pre-publishing validation of Curriculum Maps (UTP / teacher validation)
 * - Pedagogical alignment records linking assessments, activities and monthly plans to OAs
 * - Canonical baseline learning objectives repository (Chile MINEDUC & international)
 *
 * Architecture Reference: A00V15R1
 */

import type {
  LearningObjective,
  CurriculumMap,
  CurriculumCoverage,
  CurriculumValidationResult,
  CurriculumValidationStatus,
  CurriculumIssue,
  CurriculumAlignment,
  CurriculumCountryCode,
  EducationLevel,
  SubjectArea,
} from './curriculum-engine-types';

// ─────────────────────────────────────────────────────────────
// Canonical Baseline Objectives (MINEDUC Bases Curriculares)
// ─────────────────────────────────────────────────────────────

export const CANONICAL_BASELINE_OAS: readonly LearningObjective[] = [
  // Lenguaje — Básica (1° a 4°)
  {
    oa_id: 'cl_len_b14_oa01',
    code: 'OA 01',
    description: 'Reconocer que los textos escritos transmiten mensajes y que son escritos por alguien para cumplir un propósito.',
    country: 'CL',
    level: 'BASICA_1_4',
    subject: 'LENGUAJE',
    axis: 'Lectura',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['lectura', 'comprension_inicial'],
  },
  {
    oa_id: 'cl_len_b14_oa05',
    code: 'OA 05',
    description: 'Demostrar comprensión de las narraciones leídas: extrayendo información explícita e implícita; reconstruyendo la secuencia de las acciones.',
    country: 'CL',
    level: 'BASICA_1_4',
    subject: 'LENGUAJE',
    axis: 'Lectura',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['lectura', 'comprension_narrativa'],
  },
  // Matemáticas — Básica (1° a 4°)
  {
    oa_id: 'cl_mat_b14_oa04',
    code: 'OA 04',
    description: 'Comparar y ordenar números del 0 al 100 de menor a mayor y viceversa, usando material concreto y monedas nacionales.',
    country: 'CL',
    level: 'BASICA_1_4',
    subject: 'MATEMATICAS',
    axis: 'Números y operaciones',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['numeros', 'comparacion'],
  },
  {
    oa_id: 'cl_mat_b14_oa09',
    code: 'OA 09',
    description: 'Demostrar que comprende la adición y la sustracción en el ámbito del 0 al 100: usando un lenguaje cotidiano y matemático.',
    country: 'CL',
    level: 'BASICA_1_4',
    subject: 'MATEMATICAS',
    axis: 'Números y operaciones',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['operaciones', 'adicion_sustraccion'],
  },
  // Ciencias Naturales — Básica (5° y 6°)
  {
    oa_id: 'cl_cn_b56_oa01',
    code: 'OA 01',
    description: 'Reconocer y explicar que los seres vivos están formados por una o más células y que estas se organizan en tejidos, órganos y sistemas.',
    country: 'CL',
    level: 'BASICA_5_6',
    subject: 'CIENCIAS_NATURALES',
    axis: 'Ciencias de la vida',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['biologia', 'celula'],
  },
  // Historia, Geografía y Cs. Sociales — Media (1° y 2°)
  {
    oa_id: 'cl_cs_m12_oa03',
    code: 'OA 03',
    description: 'Analizar cómo las transformaciones económicas y sociales de finales del siglo XIX impactaron en la configuración del territorio nacional.',
    country: 'CL',
    level: 'MEDIA_1_2',
    subject: 'HISTORIA_GEOGRAFIA_CS',
    axis: 'Historia de Chile',
    skills: [],
    indicators: [],
    active: true,
    curriculum_version: '2018',
    tags: ['historia_chile', 'siglo_xix'],
  },
];

// ─────────────────────────────────────────────────────────────
// Learning Objectives Lookup
// ─────────────────────────────────────────────────────────────

export interface OaLookupFilters {
  readonly country?: CurriculumCountryCode;
  readonly level?: EducationLevel;
  readonly subject?: SubjectArea;
  readonly activeOnly?: boolean;
}

export function lookupLearningObjectives(
  filters?: OaLookupFilters,
  customCatalogue: readonly LearningObjective[] = CANONICAL_BASELINE_OAS,
): readonly LearningObjective[] {
  return customCatalogue.filter((oa) => {
    if (filters?.country && oa.country !== filters.country) return false;
    if (filters?.level && oa.level !== filters.level) return false;
    if (filters?.subject && oa.subject !== filters.subject) return false;
    if (filters?.activeOnly && !oa.active) return false;
    return true;
  });
}

// ─────────────────────────────────────────────────────────────
// Normalization and Search Helpers (P0-01)
// ─────────────────────────────────────────────────────────────

export function normalizeSubject(rawSubject?: string): SubjectArea | undefined {
  if (!rawSubject) return undefined;
  const s = rawSubject.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/lengua|castellano|comunicacion|literatura/.test(s)) return 'LENGUAJE';
  if (/matematica|calculo|algebra|geometria/.test(s)) return 'MATEMATICAS';
  if (/historia|sociales|geografia|ciudadania/.test(s)) return 'HISTORIA_GEOGRAFIA_CS';
  if (/biologia|quimica|fisica|naturales|ciencia/.test(s)) return 'CIENCIAS_NATURALES';
  if (/ingles|english/.test(s)) return 'INGLES';
  if (/educacion fisica|deporte|motricidad/.test(s)) return 'EDUCACION_FISICA';
  if (/arte|visual/.test(s)) return 'ARTES_VISUALES';
  if (/musica/.test(s)) return 'MUSICA';
  if (/tecnologia|computacion|informatica/.test(s)) return 'TECNOLOGIA';
  if (/orientacion/.test(s)) return 'ORIENTACION';
  if (/religion|teologia/.test(s)) return 'RELIGION';
  if (/filosofia/.test(s)) return 'FILOSOFIA';
  return undefined;
}

export function normalizeEducationLevel(rawLevel?: string): EducationLevel | undefined {
  if (!rawLevel) return undefined;
  const l = rawLevel.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/kinder|prekinder|preescolar|parvular/.test(l)) return 'PREESCOLAR';
  if (/(?:1|2|3|4)(?:°|ro|do|to|ero)?\s*(?:basico|basica|b\b)/.test(l) || /basica_1_4/.test(l)) return 'BASICA_1_4';
  if (/(?:5|6)(?:°|to)?\s*(?:basico|basica|b\b)/.test(l) || /basica_5_6/.test(l)) return 'BASICA_5_6';
  if (/(?:7|8)(?:°|mo|vo)?\s*(?:basico|basica|b\b)/.test(l) || /basica_7_8/.test(l)) return 'BASICA_7_8';
  if (/(?:1|2)(?:°|ro|do|ero)?\s*(?:medio|media|m\b)/.test(l) || /media_1_2/.test(l)) return 'MEDIA_1_2';
  if (/(?:3|4)(?:°|ro|to)?\s*(?:medio|media|m\b)/.test(l) || /media_3_4/.test(l)) return 'MEDIA_3_4';
  if (/tecnico|tp|vocacional/.test(l)) return 'TECNICO';
  if (/especial|diferencial/.test(l)) return 'ESPECIAL';
  return undefined;
}

export function formatObjectiveWithProvenance(oa: LearningObjective): string {
  return `[${oa.code} | MINEDUC ${oa.country} ${oa.curriculum_version}] ${oa.description}`;
}

export function formatMultipleObjectives(oas: readonly LearningObjective[]): string {
  if (oas.length === 0) return '';
  if (oas.length === 1) return formatObjectiveWithProvenance(oas[0]);
  return oas.map((oa) => `- ${formatObjectiveWithProvenance(oa)}`).join('\n');
}

export function parseObjectiveProvenance(text: string): {
  code?: string;
  country?: string;
  version?: string;
  isCatalog: boolean;
} {
  if (!text) return { isCatalog: false };
  const match = text.match(/\[(OA\s*\d+)\s*\|\s*MINEDUC\s*([A-Z]{2})\s*(\d{4})\]/i);
  if (match) {
    return {
      code: match[1].toUpperCase(),
      country: match[2].toUpperCase(),
      version: match[3],
      isCatalog: true,
    };
  }
  return { isCatalog: false };
}

export function searchLearningObjectives(
  query: string,
  filters?: OaLookupFilters,
  customCatalogue: readonly LearningObjective[] = CANONICAL_BASELINE_OAS,
): readonly LearningObjective[] {
  const base = lookupLearningObjectives(filters, customCatalogue);
  if (!query || !query.trim()) return base;
  const q = query.trim().toLowerCase();
  return base.filter((oa) => {
    return (
      oa.code.toLowerCase().includes(q) ||
      oa.description.toLowerCase().includes(q) ||
      oa.axis.toLowerCase().includes(q) ||
      oa.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

// ─────────────────────────────────────────────────────────────
// Coverage Analysis (§172, SRC10.FAIL.07)
// ─────────────────────────────────────────────────────────────

export function computeCurriculumCoverage(
  requiredOas: readonly LearningObjective[],
  map: CurriculumMap,
  minimumThresholdPercent: number = 80,
): CurriculumCoverage {
  const requiredIds = new Set(requiredOas.map((o) => o.oa_id));
  const coveredIds = new Set<string>();
  const insufficientTimeIds = new Set<string>();

  for (const period of map.periods) {
    for (const unit of period.units) {
      for (const id of unit.oa_ids) {
        if (requiredIds.has(id)) {
          coveredIds.add(id);
        }
        if (unit.duration_weeks < 1) {
          insufficientTimeIds.add(id);
        }
      }
    }
  }

  const totalOaCount = requiredOas.length;
  const coveredOaCount = coveredIds.size;
  const coveragePercent = totalOaCount > 0 ? Math.round((coveredOaCount / totalOaCount) * 100) : 100;

  const uncoveredOaIds = requiredOas
    .filter((o) => !coveredIds.has(o.oa_id))
    .map((o) => o.oa_id);

  const meetsMinimum = coveragePercent >= minimumThresholdPercent;

  return {
    total_oa_count: totalOaCount,
    covered_oa_count: coveredOaCount,
    coverage_percent: coveragePercent,
    uncovered_oa_ids: uncoveredOaIds,
    insufficient_time_oa_ids: Array.from(insufficientTimeIds),
    meets_minimum: meetsMinimum,
    minimum_threshold_percent: minimumThresholdPercent,
  };
}

// ─────────────────────────────────────────────────────────────
// Map Validation Engine (SRC06.C04: Validation before publishing)
// ─────────────────────────────────────────────────────────────

export function validateCurriculumMap(
  map: CurriculumMap,
  requiredOas: readonly LearningObjective[],
  validator: { id: string; role: string },
): CurriculumValidationResult {
  const issues: CurriculumIssue[] = [];
  const coverage = computeCurriculumCoverage(requiredOas, map);

  // 1. Coverage Gap Check
  if (!coverage.meets_minimum) {
    issues.push({
      issue_type: 'OA_NOT_COVERED',
      severity: 'ERROR',
      description: `Cobertura insuficiente: ${coverage.coverage_percent}% (mínimo requerido: ${coverage.minimum_threshold_percent}%)`,
      affected_ids: coverage.uncovered_oa_ids,
      suggestion: 'Incorpore los OAs faltantes en las unidades didácticas del semestre.',
    });
  }

  // 2. Insufficient time allocation
  if (coverage.insufficient_time_oa_ids.length > 0) {
    issues.push({
      issue_type: 'INSUFFICIENT_TIME',
      severity: 'WARNING',
      description: 'Existen OAs asignados a unidades con duración menor a 1 semana.',
      affected_ids: coverage.insufficient_time_oa_ids,
      suggestion: 'Revise la distribución de semanas por unidad.',
    });
  }

  // 3. Assessment Gap Check (covered OAs must have at least 1 planned assessment)
  const assessedOaIds = new Set<string>();
  for (const period of map.periods) {
    for (const unit of period.units) {
      for (const assessment of unit.planned_assessments) {
        for (const targetId of assessment.target_oa_ids) {
          assessedOaIds.add(targetId);
        }
      }
    }
  }

  const unassessedOas: string[] = [];
  for (const period of map.periods) {
    for (const unit of period.units) {
      for (const oaId of unit.oa_ids) {
        if (!assessedOaIds.has(oaId)) {
          unassessedOas.push(oaId);
        }
      }
    }
  }

  if (unassessedOas.length > 0) {
    issues.push({
      issue_type: 'ASSESSMENT_GAP',
      severity: 'WARNING',
      description: 'OAs incluidos en unidades sin instrumento de evaluación formativo o sumativo planificado.',
      affected_ids: Array.from(new Set(unassessedOas)),
      suggestion: 'Planifique al menos una evaluación formativa o sumativa para cada OA.',
    });
  }

  // Determine status
  const hasErrors = issues.some((i) => i.severity === 'ERROR');
  const status: CurriculumValidationStatus = hasErrors ? 'REJECTED' : 'VALIDATED';

  return {
    map_id: map.map_id,
    validated_at: new Date().toISOString(),
    validator_id: validator.id,
    validator_role: validator.role,
    status,
    coverage,
    issues,
    comments: hasErrors
      ? 'La planificación presenta brechas curriculares críticas que deben corregirse antes de publicar.'
      : 'Planificación curricular validada con cobertura adecuada.',
  };
}

// ─────────────────────────────────────────────────────────────
// Content Alignment Creator
// ─────────────────────────────────────────────────────────────

export function createCurriculumAlignment(params: {
  readonly source_type: 'ASSESSMENT' | 'ACTIVITY' | 'RESOURCE' | 'MONTHLY_PLAN' | 'WEEKLY_PLAN';
  readonly source_id: string;
  readonly oa_ids: readonly string[];
  readonly indicator_ids?: readonly string[];
  readonly skill_ids?: readonly string[];
  readonly aligned_by: string;
  readonly teacher_verified?: boolean;
}): CurriculumAlignment {
  const isTeacher = params.teacher_verified ?? true;
  return {
    source_type: params.source_type,
    source_id: params.source_id,
    oa_ids: [...params.oa_ids],
    indicator_ids: params.indicator_ids ? [...params.indicator_ids] : [],
    skill_ids: params.skill_ids ? [...params.skill_ids] : [],
    confidence: isTeacher ? 'HIGH' : 'MEDIUM',
    teacher_verified: isTeacher,
    aligned_by: params.aligned_by,
    aligned_at: new Date().toISOString(),
  };
}
