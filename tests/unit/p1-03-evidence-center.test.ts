import { describe, it, expect } from "vitest";
import {
  createEvidenceItem,
  computePortfolioSummary,
  compileStudentPortfolio,
  filterEvidenceForAudience,
  evaluateProgressAlerts,
} from "@/lib/evidence/evidence-center-service";
import type { EvidenceItem } from "@/lib/evidence/evidence-center-types";

describe("P1-03 Unit: Evidence Center & Longitudinal Portfolio Engine", () => {
  it("validates and creates an immutable EvidenceItem", () => {
    const item = createEvidenceItem({
      tenant_id: "teacher-123",
      student_id: "student-456",
      course_id: "course-789",
      teacher_id: "teacher-123",
      evidence_type: "FORMATIVE_OBSERVATION",
      title: "Observación de Comprensión Lectora",
      content: {
        narrative: "Estudiante logra identificar ideas principales con apoyo.",
        achievement_level: "DEVELOPING",
      },
      curriculum_alignment: {
        oa_ids: ["OA 01"],
        skill_ids: [],
        indicator_ids: [],
      },
      privacy_level: "STANDARD",
      visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
      attachments: [],
    });

    expect(item.evidence_id).toMatch(/^evi_/);
    expect(item.title).toBe("Observación de Comprensión Lectora");
    expect(Object.isFrozen(item)).toBe(true);
    expect(item.curriculum_alignment?.oa_ids).toContain("OA 01");
  });

  it("throws when title or mandatory IDs are missing", () => {
    expect(() =>
      createEvidenceItem({
        tenant_id: "",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "STUDENT_WORK",
        title: "Test",
        content: {},
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      })
    ).toThrow();

    expect(() =>
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "STUDENT_WORK",
        title: "   ",
        content: {},
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      })
    ).toThrow();
  });

  it("computes portfolio summary and progress trend (IMPROVING)", () => {
    const items: EvidenceItem[] = [
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 1",
        content: { percentage: 50 },
        curriculum_alignment: { oa_ids: ["OA 01"], skill_ids: [], indicator_ids: [] },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 2",
        content: { percentage: 65 },
        curriculum_alignment: { oa_ids: ["OA 05"], skill_ids: [], indicator_ids: [] },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 3",
        content: { percentage: 85 },
        curriculum_alignment: { oa_ids: ["OA 05"], skill_ids: [], indicator_ids: [] },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
    ];

    const summary = computePortfolioSummary(items, 6);
    expect(summary.total_items).toBe(3);
    expect(summary.average_score).toBe(66.7);
    expect(summary.trend).toBe("IMPROVING");
    expect(summary.oa_coverage_count).toBe(2); // OA 01, OA 05
    expect(summary.oa_gap_count).toBe(4); // 6 - 2 = 4
  });

  it("detects progress alerts when trajectory is declining below threshold", () => {
    const decliningItems: EvidenceItem[] = [
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 1",
        content: { percentage: 70 },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 2",
        content: { percentage: 50 },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
      createEvidenceItem({
        tenant_id: "t1",
        student_id: "s1",
        course_id: "c1",
        teacher_id: "t1",
        evidence_type: "ASSESSMENT_RESULT",
        title: "Ev 3",
        content: { percentage: 40 },
        privacy_level: "STANDARD",
        visibility: { teacher: true, utp: true, family: false, student: false, leadership: false },
        attachments: [],
      }),
    ];

    const portfolio = compileStudentPortfolio({
      tenant_id: "t1",
      student_id: "s1",
      course_id: "c1",
      academic_year: 2026,
      items: decliningItems,
      totalCurriculumOas: 6,
    });

    expect(portfolio.summary.trend).toBe("DECLINING");
    const alerts = evaluateProgressAlerts(portfolio, decliningItems);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].alert_type).toBe("DECLINING_PERFORMANCE");
  });

  it("enforces teacher confidential privacy boundaries: hides confidential from other audiences", () => {
    const confidentialItem = createEvidenceItem({
      tenant_id: "t1",
      student_id: "s1",
      course_id: "c1",
      teacher_id: "t1",
      evidence_type: "BEHAVIORAL_NOTE",
      title: "Nota Interna Docente",
      content: { narrative: "Observación privada sobre dinámicas de grupo." },
      privacy_level: "CONFIDENTIAL",
      visibility: { teacher: true, utp: false, family: false, student: false, leadership: false },
      attachments: [],
    });

    // Teacher has full access
    const teacherView = filterEvidenceForAudience(confidentialItem, "TEACHER");
    expect(teacherView).not.toBeNull();
    expect(teacherView?.title).toBe("Nota Interna Docente");

    // Family and Student views return null
    expect(filterEvidenceForAudience(confidentialItem, "FAMILY")).toBeNull();
    expect(filterEvidenceForAudience(confidentialItem, "STUDENT")).toBeNull();
    expect(filterEvidenceForAudience(confidentialItem, "UTP")).toBeNull();
  });
});
