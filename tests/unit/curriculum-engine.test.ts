/**
 * PROFE A+ — Curriculum Engine Unit Tests
 * Tests runtime capabilities:
 * - Baseline learning objective lookup
 * - Curricular coverage computation
 * - Map validation and pre-publishing approval
 * - Alignment record creation
 */

import { describe, it, expect } from 'vitest';
import {
  lookupLearningObjectives,
  computeCurriculumCoverage,
  validateCurriculumMap,
  createCurriculumAlignment,
  CANONICAL_BASELINE_OAS,
} from '../../src/lib/curriculum/curriculum-engine-service';
import type {
  CurriculumMap,
  LearningObjective,
} from '../../src/lib/curriculum/curriculum-engine-types';

describe('Curriculum Engine Service', () => {
  describe('Baseline Learning Objectives Lookup', () => {
    it('should filter objectives by country and subject', () => {
      const lenguajeOas = lookupLearningObjectives({
        country: 'CL',
        subject: 'LENGUAJE',
      });
      expect(lenguajeOas.length).toBeGreaterThan(0);
      for (const oa of lenguajeOas) {
        expect(oa.country).toBe('CL');
        expect(oa.subject).toBe('LENGUAJE');
      }
    });

    it('should filter objectives by level', () => {
      const basicaOas = lookupLearningObjectives({
        level: 'BASICA_1_4',
      });
      expect(basicaOas.length).toBeGreaterThan(0);
      for (const oa of basicaOas) {
        expect(oa.level).toBe('BASICA_1_4');
      }
    });
  });

  describe('Curriculum Coverage Calculation', () => {
    const testOas = CANONICAL_BASELINE_OAS.slice(0, 4); // 4 OAs

    const sampleMap: CurriculumMap = {
      map_id: 'map_001',
      tenant_id: 'tenant_test',
      teacher_id: 'teacher_test',
      course_id: 'course_101',
      subject: 'LENGUAJE',
      level: 'BASICA_1_4',
      country: 'CL',
      year: 2026,
      validation_status: 'DRAFT',
      published: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      periods: [
        {
          period_id: 'per_1',
          name: 'Semestre 1',
          period_type: 'SEMESTER',
          start_date: '2026-03-01',
          end_date: '2026-07-15',
          units: [
            {
              unit_id: 'unit_1',
              name: 'Unidad 1',
              description: 'Comprensión inicial',
              unit_number: 1,
              oa_ids: [testOas[0].oa_id, testOas[1].oa_id],
              duration_weeks: 6,
              focus_skills: ['Lectura'],
              planned_assessments: [
                {
                  assessment_type: 'FORMATIVE',
                  description: 'Control de lectura 1',
                  target_oa_ids: [testOas[0].oa_id],
                  target_indicator_ids: [],
                },
              ],
            },
          ],
        },
      ],
    };

    it('should compute partial coverage correctly (2/4 = 50%)', () => {
      const coverage = computeCurriculumCoverage(testOas, sampleMap, 80);
      expect(coverage.total_oa_count).toBe(4);
      expect(coverage.covered_oa_count).toBe(2);
      expect(coverage.coverage_percent).toBe(50);
      expect(coverage.meets_minimum).toBe(false);
      expect(coverage.uncovered_oa_ids.length).toBe(2);
    });

    it('should compute 100% coverage when all OAs are included', () => {
      const fullMap: CurriculumMap = {
        ...sampleMap,
        periods: [
          {
            ...sampleMap.periods[0],
            units: [
              {
                ...sampleMap.periods[0].units[0],
                oa_ids: testOas.map((o) => o.oa_id),
              },
            ],
          },
        ],
      };

      const coverage = computeCurriculumCoverage(testOas, fullMap, 80);
      expect(coverage.covered_oa_count).toBe(4);
      expect(coverage.coverage_percent).toBe(100);
      expect(coverage.meets_minimum).toBe(true);
      expect(coverage.uncovered_oa_ids.length).toBe(0);
    });
  });

  describe('Pre-Publishing Map Validation', () => {
    const testOas = CANONICAL_BASELINE_OAS.slice(0, 2);

    it('should reject map when coverage does not meet minimum threshold', () => {
      const partialMap: CurriculumMap = {
        map_id: 'map_rej',
        tenant_id: 't_1',
        teacher_id: 'tch_1',
        course_id: 'c_1',
        subject: 'LENGUAJE',
        level: 'BASICA_1_4',
        country: 'CL',
        year: 2026,
        validation_status: 'DRAFT',
        published: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        periods: [
          {
            period_id: 'p_1',
            name: 'P1',
            period_type: 'SEMESTER',
            start_date: '2026-03-01',
            end_date: '2026-07-01',
            units: [
              {
                unit_id: 'u_1',
                name: 'U1',
                description: 'Solo 1 OA',
                unit_number: 1,
                oa_ids: [testOas[0].oa_id], // Only 1 of 2 covered = 50%
                duration_weeks: 4,
                focus_skills: [],
                planned_assessments: [
                  {
                    assessment_type: 'FORMATIVE',
                    description: 'Quiz 1',
                    target_oa_ids: [testOas[0].oa_id],
                    target_indicator_ids: [],
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = validateCurriculumMap(partialMap, testOas, {
        id: 'utp_1',
        role: 'COORDINADOR_UTP',
      });

      expect(result.status).toBe('REJECTED');
      expect(result.issues.some((i) => i.severity === 'ERROR')).toBe(true);
    });

    it('should validate map when coverage is 100% and assessments are planned', () => {
      const validMap: CurriculumMap = {
        map_id: 'map_val',
        tenant_id: 't_1',
        teacher_id: 'tch_1',
        course_id: 'c_1',
        subject: 'LENGUAJE',
        level: 'BASICA_1_4',
        country: 'CL',
        year: 2026,
        validation_status: 'DRAFT',
        published: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        periods: [
          {
            period_id: 'p_1',
            name: 'P1',
            period_type: 'SEMESTER',
            start_date: '2026-03-01',
            end_date: '2026-07-01',
            units: [
              {
                unit_id: 'u_1',
                name: 'U1',
                description: 'Both OAs covered',
                unit_number: 1,
                oa_ids: [testOas[0].oa_id, testOas[1].oa_id],
                duration_weeks: 8,
                focus_skills: [],
                planned_assessments: [
                  {
                    assessment_type: 'SUMMATIVE',
                    description: 'Evaluación de unidad',
                    target_oa_ids: [testOas[0].oa_id, testOas[1].oa_id],
                    target_indicator_ids: [],
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = validateCurriculumMap(validMap, testOas, {
        id: 'utp_1',
        role: 'COORDINADOR_UTP',
      });

      expect(result.status).toBe('VALIDATED');
      expect(result.issues.some((i) => i.severity === 'ERROR')).toBe(false);
    });
  });

  describe('Curriculum Alignment Creator', () => {
    it('should create alignment record with teacher verification by default', () => {
      const alignment = createCurriculumAlignment({
        source_type: 'ASSESSMENT',
        source_id: 'eval_101',
        oa_ids: ['cl_len_b14_oa01', 'cl_len_b14_oa05'],
        aligned_by: 'teacher_123',
      });

      expect(alignment.source_type).toBe('ASSESSMENT');
      expect(alignment.source_id).toBe('eval_101');
      expect(alignment.oa_ids.length).toBe(2);
      expect(alignment.confidence).toBe('HIGH');
      expect(alignment.teacher_verified).toBe(true);
    });
  });
});
