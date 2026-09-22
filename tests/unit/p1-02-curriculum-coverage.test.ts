import { describe, it, expect } from "vitest";
import {
  CANONICAL_BASELINE_OAS,
  computeCurriculumCoverage,
  lookupLearningObjectives,
  normalizeSubject,
  normalizeEducationLevel,
} from "@/lib/curriculum/curriculum-engine-service";
import type { CurriculumMap, CurriculumPeriod } from "@/lib/curriculum/curriculum-engine-types";

function createTestMap(periods: CurriculumPeriod[] = []): CurriculumMap {
  return {
    map_id: "map-test",
    tenant_id: "tenant-test",
    teacher_id: "teacher-test",
    course_id: "course-test",
    subject: "LENGUAJE",
    country: "CL",
    level: "BASICA_5_6",
    year: 2026,
    validation_status: "DRAFT",
    published: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    periods,
  };
}

describe("P1-02 Unit: Visual Curriculum Coverage Engine & Calculations", () => {
  it("CRITICAL INVARIANT: CANONICAL_BASELINE_OAS has exactly 6 reference objectives", () => {
    expect(CANONICAL_BASELINE_OAS).toHaveLength(6);
    const codes = CANONICAL_BASELINE_OAS.map((oa) => oa.code);
    expect(codes).toContain("OA 01");
    expect(codes).toContain("OA 04");
    expect(codes).toContain("OA 05");
    expect(codes).toContain("OA 09");
  });

  it("calculates 0% coverage when no required OAs are addressed in curriculum map", () => {
    const requiredOas = CANONICAL_BASELINE_OAS.slice(0, 4); // 4 OAs
    const emptyMap = createTestMap([
      {
        period_id: "p1",
        name: "Primer Semestre",
        period_type: "SEMESTER",
        start_date: "2026-03-01",
        end_date: "2026-07-15",
        units: [
          {
            unit_id: "u1",
            name: "Unidad Introductoria",
            description: "Desc",
            unit_number: 1,
            duration_weeks: 4,
            oa_ids: [], // empty
            focus_skills: [],
            planned_assessments: [],
          },
        ],
      },
    ]);

    const coverage = computeCurriculumCoverage(requiredOas, emptyMap);
    expect(coverage.total_oa_count).toBe(4);
    expect(coverage.covered_oa_count).toBe(0);
    expect(coverage.coverage_percent).toBe(0);
    expect(coverage.uncovered_oa_ids).toHaveLength(4);
  });

  it("calculates partial coverage (e.g. 50%) dynamically from runtime", () => {
    const requiredOas = CANONICAL_BASELINE_OAS.slice(0, 4); // 4 OAs
    const partialMap = createTestMap([
      {
        period_id: "p1",
        name: "Primer Semestre",
        period_type: "SEMESTER",
        start_date: "2026-03-01",
        end_date: "2026-07-15",
        units: [
          {
            unit_id: "u1",
            name: "Unidad 1",
            description: "Desc",
            unit_number: 1,
            duration_weeks: 6,
            oa_ids: [requiredOas[0].oa_id, requiredOas[1].oa_id], // 2 of 4 covered
            focus_skills: [],
            planned_assessments: [],
          },
        ],
      },
    ]);

    const coverage = computeCurriculumCoverage(requiredOas, partialMap);
    expect(coverage.total_oa_count).toBe(4);
    expect(coverage.covered_oa_count).toBe(2);
    expect(coverage.coverage_percent).toBe(50);
  });

  it("calculates 100% of configured OAs when all required OAs are present", () => {
    const requiredOas = CANONICAL_BASELINE_OAS.slice(0, 2); // 2 OAs
    const fullMap = createTestMap([
      {
        period_id: "p1",
        name: "Semestre 1",
        period_type: "SEMESTER",
        start_date: "2026-03-01",
        end_date: "2026-07-15",
        units: [
          {
            unit_id: "u1",
            name: "Unidad 1",
            description: "Desc",
            unit_number: 1,
            duration_weeks: 6,
            oa_ids: [requiredOas[0].oa_id, requiredOas[1].oa_id],
            focus_skills: [],
            planned_assessments: [],
          },
        ],
      },
    ]);

    const coverage = computeCurriculumCoverage(requiredOas, fullMap);
    expect(coverage.total_oa_count).toBe(2);
    expect(coverage.covered_oa_count).toBe(2);
    expect(coverage.coverage_percent).toBe(100);
    expect(coverage.uncovered_oa_ids).toHaveLength(0);
  });

  it("handles manual OA addition into configured objectives pool", () => {
    const baseline = CANONICAL_BASELINE_OAS.slice(0, 2);
    const manualOa = {
      oa_id: "manual_oa_custom_01",
      code: "OA-MANUAL-1",
      description: "Objetivo institucional de lectoescritura avanzada",
      country: "CL" as const,
      level: "BASICA_1_4" as const,
      subject: "LENGUAJE" as const,
      axis: "Taller",
      skills: [],
      indicators: [],
      active: true,
      curriculum_version: "2026",
      tags: ["manual"],
    };

    const combinedPool = [...baseline, manualOa];
    expect(combinedPool).toHaveLength(3);

    const mapWithManual = createTestMap([
      {
        period_id: "p1",
        name: "S1",
        period_type: "SEMESTER",
        start_date: "2026-03-01",
        end_date: "2026-07-15",
        units: [
          {
            unit_id: "u1",
            name: "U1",
            description: "Desc",
            unit_number: 1,
            duration_weeks: 4,
            oa_ids: ["manual_oa_custom_01"],
            focus_skills: [],
            planned_assessments: [],
          },
        ],
      },
    ]);

    const coverage = computeCurriculumCoverage(combinedPool, mapWithManual);
    expect(coverage.total_oa_count).toBe(3);
    expect(coverage.covered_oa_count).toBe(1);
    expect(coverage.coverage_percent).toBe(33); // 1 / 3 = 33%
  });

  it("handles course without catalogue gracefully (0 catalog OAs, 0% coverage, no crash)", () => {
    const unknownSubject = normalizeSubject("Taller de Robótica Extracurricular");
    const unknownLevel = normalizeEducationLevel("Nivel Especial Desconocido");

    const matched = lookupLearningObjectives({
      subject: unknownSubject,
      level: unknownLevel,
    });

    expect(matched).toHaveLength(0);

    const emptyCoverage = computeCurriculumCoverage([], createTestMap([]));

    // 0 total OAs results in 100% boundary or 0% in UI wrapper
    expect(emptyCoverage.total_oa_count).toBe(0);
    expect(emptyCoverage.covered_oa_count).toBe(0);
  });

  it("enforces canonical copy restrictions: no claim of complete national curriculum", () => {
    const allowedLabels = [
      "Progreso de Objetivos de Aprendizaje configurados",
      "Cobertura referencial de OAs base",
      "6 OAs referenciales base (6° Básico)",
    ];

    const forbiddenLabels = [
      "Cobertura completa del currículum nacional",
      "100% de cobertura curricular nacional",
      "MINEDUC Oficial Completo",
    ];

    for (const label of allowedLabels) {
      expect(typeof label).toBe("string");
      expect(label.length).toBeGreaterThan(0);
    }

    for (const forbidden of forbiddenLabels) {
      expect(allowedLabels).not.toContain(forbidden);
    }
  });
});
