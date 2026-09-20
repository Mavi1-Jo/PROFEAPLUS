import { describe, it, expect } from 'vitest';
import {
  addBusinessDays,
  createChileARCOPPetition,
  resolveChileARCOPPetition,
  evaluateMinorConsentEligibility,
  classifySecurityBreach,
  auditChileLawPrinciples,
  validateEducationalAIAssessment,
} from '../../src/lib/data-lifecycle/chile-law-21719-service';
import type { ParentalConsentRecord } from '../../src/lib/data-lifecycle/chile-law-21719-types';
import {
  getCountryPack,
  validateChileanRUT,
  validateFiscalId,
  convertGrade,
  getLocalizedVocabulary,
} from '../../src/lib/country-pack/country-pack-service';
import {
  calculateRiskLevel,
  evaluateMitigationCoverage,
  evaluateSecurityReview,
} from '../../src/lib/security/threat-model-validator';
import type {
  ThreatVector,
  MitigationControl,
  SecurityReviewRequirement,
} from '../../src/lib/security/threat-model-types';

describe('Chile Law 21.719 Compliance Service (§168, REUSE_MAP #14)', () => {
  it('adds business days correctly skipping weekends', () => {
    // Friday
    const friday = new Date('2026-09-25T12:00:00Z');
    // 1 business day after Friday is Monday
    const monday = addBusinessDays(friday, 1);
    expect(monday.getDay()).toBe(1); // 1 = Monday
  });

  it('creates an ARCOP petition with 15 business days statutory deadline', () => {
    const monday = new Date('2026-09-21T10:00:00Z');
    const petition = createChileARCOPPetition({
      tenant_id: 'ten_school_01',
      requester_type: 'APODERADO',
      requester_id: 'apo_123',
      right_exercised: 'BLOQUEO',
      received_at: monday.toISOString(),
    });

    expect(petition.petition_id).toMatch(/^arcop_/);
    expect(petition.statutory_deadline_business_days).toBe(15);
    expect(petition.status).toBe('RECEIVED');

    const receivedTime = new Date(petition.received_at).getTime();
    const deadlineTime = new Date(petition.deadline_at).getTime();
    // 15 business days is at least 19 calendar days
    const diffCalendarDays = (deadlineTime - receivedTime) / (1000 * 3600 * 24);
    expect(diffCalendarDays).toBeGreaterThanOrEqual(19);
  });

  it('resolves an ARCOP petition with resolution justification', () => {
    const petition = createChileARCOPPetition({
      tenant_id: 'ten_school_01',
      requester_type: 'DOCENTE',
      requester_id: 'tch_001',
      right_exercised: 'ACCESS',
    });

    const resolved = resolveChileARCOPPetition(petition, {
      outcome: 'ACCEPTED',
      action_summary: 'Se entrega copia cifrada del expediente pedagógico al titular.',
    });

    expect(resolved.status).toBe('COMPLETED');
    expect(resolved.resolution?.outcome).toBe('ACCEPTED');
    expect(resolved.resolution?.action_summary).toContain('copia cifrada');
  });

  it('evaluates minor consent by age bracket under Law 21.719', () => {
    const sampleConsent: ParentalConsentRecord = {
      consent_id: 'cst_01',
      tenant_id: 'ten_01',
      student_id: 'stu_under_14',
      age_bracket: 'UNDER_14',
      guardian_id: 'apo_99',
      guardian_relationship: 'MADRE',
      purpose: 'EDUCATIONAL_CORE',
      granted_at: '2026-03-01T00:00:00Z',
      status: 'ACTIVE',
      verification_method: 'PORTAL_AUTH',
      integrity_hash: 'hash_abc123',
    };

    // 1. Under 14 without consent -> invalid
    const under14NoConsent = evaluateMinorConsentEligibility({ age: 12 });
    expect(under14NoConsent.consent_valid).toBe(false);
    expect(under14NoConsent.age_bracket).toBe('UNDER_14');

    // 2. Under 14 with active parental consent -> valid
    const under14WithConsent = evaluateMinorConsentEligibility({
      age: 12,
      consentRecord: sampleConsent,
    });
    expect(under14WithConsent.consent_valid).toBe(true);

    // 3. Progressive autonomy (14-17)
    const progressive = evaluateMinorConsentEligibility({
      age: 16,
      consentRecord: sampleConsent,
    });
    expect(progressive.age_bracket).toBe('BETWEEN_14_AND_18');
    expect(progressive.consent_valid).toBe(true);

    // 4. Adult student (18+)
    const adult = evaluateMinorConsentEligibility({ age: 19 });
    expect(adult.age_bracket).toBe('ADULT_STUDENT');
    expect(adult.consent_valid).toBe(true);
  });

  it('classifies security breach and triggers 72h Agency notification for minors', () => {
    const minorBreach = classifySecurityBreach({
      tenant_id: 'ten_school_01',
      breach_type: 'CONFIDENTIALITY',
      affected_categories: ['ASSESSMENT_DATA', 'COMMUNICATION_LOG'],
      estimated_affected_subjects: 15,
      includes_minors: true,
      root_cause: 'Fuga de token temporal en endpoint de calificaciones',
    });

    expect(minorBreach.risk_level).toBe('HIGH');
    expect(minorBreach.requires_agency_notification).toBe(true);
  });

  it('audits the 8 statutory principles of Art. 3', () => {
    const checks = auditChileLawPrinciples();
    expect(checks.length).toBe(8);
    const principleNames = checks.map((c) => c.principle);
    expect(principleNames).toContain('LICITUD_Y_LEALTAD');
    expect(principleNames).toContain('PROPORCIONALIDAD');
    expect(principleNames).toContain('RESPONSABILIDAD_PROACTIVA');
  });

  it('validates educational AI assessment invariants', () => {
    const validAssessment = validateEducationalAIAssessment({
      tenant_id: 'ten_01',
      ai_feature_name: 'Retroalimentación formativa de ensayos',
      model_family: 'gemini-1.5-pro',
      pii_redaction_verified: true,
      prompt_storage_policy: 'EPHEMERAL',
      human_in_the_loop_mandatory: true,
      automated_grading_stand_alone: false,
      residual_risk_level: 'LOW',
      dpo_approved: true,
    });

    expect(validAssessment.assessment_id).toMatch(/^eai_/);

    // Rejects autonomous stand-alone grading
    expect(() =>
      validateEducationalAIAssessment({
        tenant_id: 'ten_01',
        ai_feature_name: 'Evaluación autónoma sin docente',
        model_family: 'gemini-1.5-pro',
        pii_redaction_verified: true,
        prompt_storage_policy: 'EPHEMERAL',
        human_in_the_loop_mandatory: true,
        automated_grading_stand_alone: true as unknown as false,
        residual_risk_level: 'LOW',
        dpo_approved: true,
      })
    ).toThrow(/Autonomous grading without teacher is prohibited/);
  });
});

describe('Country Pack & Localization Service (§169, REUSE_MAP #15)', () => {
  it('retrieves Chilean canonical country pack', () => {
    const pack = getCountryPack('CL');
    expect(pack.metadata.country_name).toBe('Chile');
    expect(pack.metadata.status).toBe('GA');
    expect(pack.ministry.authority_name).toContain('MINEDUC');
    expect(pack.grading.default_scale).toBe('CHILE_NUMERIC_1_TO_7');
  });

  it('validates Chilean RUT verification digit modulo 11', () => {
    // Valid RUTs
    expect(validateChileanRUT('11.111.111-1')).toBe(true);
    expect(validateChileanRUT('11111111-1')).toBe(true);
    expect(validateFiscalId('11.111.111-1', 'CL')).toBe(true);

    // Invalid RUTs
    expect(validateChileanRUT('11.111.111-2')).toBe(false);
    expect(validateChileanRUT('invalid-rut')).toBe(false);
  });

  it('converts grades across country scales', () => {
    // Max grade: 7.0 in Chile = 10.0 in Mexico
    expect(convertGrade(7.0, 'CL', 'MX')).toBe(10.0);
    // Min grade: 1.0 in Chile = 5.0 in Mexico
    expect(convertGrade(1.0, 'CL', 'MX')).toBe(5.0);
    // Mid grade: 4.0 in Chile (50% range) = 7.5 in Mexico
    expect(convertGrade(4.0, 'CL', 'MX')).toBe(7.5);
  });

  it('provides localized educational vocabulary', () => {
    const vocabCL = getLocalizedVocabulary('CL');
    const vocabMX = getLocalizedVocabulary('MX');

    expect(vocabCL.guardian).toBe('Apoderado');
    expect(vocabMX.guardian).toContain('Tutor');

    expect(vocabCL.head_teacher).toBe('Profesor Jefe');
    expect(vocabMX.head_teacher).toBe('Tutor de Grupo');
  });
});

describe('Threat Model Validator (§156, REUSE_MAP #12)', () => {
  it('calculates risk levels based on impact and likelihood', () => {
    const critical = calculateRiskLevel('SEVERE', 'ALMOST_CERTAIN');
    expect(critical.score).toBe(25);
    expect(critical.risk_level).toBe('CRITICAL');

    const low = calculateRiskLevel('LOW', 'RARE');
    expect(low.score).toBe(2);
    expect(low.risk_level).toBe('LOW');
  });

  it('evaluates mitigation coverage and residual risk', () => {
    const vector: ThreatVector = {
      vector_id: 'TV_AI_HALLUCINATION',
      category: 'AI_QUALITY',
      name: 'Alucinación pedagógica en rúbrica',
      description: 'Generación de conceptos curriculares inexistentes',
      impact: 'HIGH',
      likelihood: 'POSSIBLE',
      risk_level: 'HIGH',
      mitigation_ids: ['MC_HITL_MANDATORY', 'MC_CURRICULUM_VALIDATION'],
      source_ref: 'SRC15.RISK.QUALITY',
      reviewed_at: '2026-09-20T00:00:00Z',
    };

    const controls: MitigationControl[] = [
      {
        control_id: 'MC_HITL_MANDATORY',
        name: 'Revisión docente obligatoria',
        description: 'Todo borrador requiere aprobación humana',
        control_type: 'PREVENTIVE',
        status: 'IMPLEMENTED',
        effectiveness: 'HIGH',
        implementation_layer: 'APPLICATION',
        evidence_refs: ['src/lib/curriculum/curriculum-engine-service.ts'],
        mitigates_vectors: ['TV_AI_HALLUCINATION'],
      },
      {
        control_id: 'MC_CURRICULUM_VALIDATION',
        name: 'Validación contra Bases Curriculares Mineduc',
        description: 'Verificación estricta de OA contra catálogo',
        control_type: 'PREVENTIVE',
        status: 'IMPLEMENTED',
        effectiveness: 'HIGH',
        implementation_layer: 'APPLICATION',
        evidence_refs: ['src/lib/curriculum/curriculum-engine-service.ts'],
        mitigates_vectors: ['TV_AI_HALLUCINATION'],
      },
    ];

    const evaluation = evaluateMitigationCoverage(vector, controls);
    expect(evaluation.covered).toBe(true);
    expect(evaluation.active_controls.length).toBe(2);
    expect(evaluation.missing_controls.length).toBe(0);
    // Residual risk reduced from HIGH to LOW thanks to HIGH effectiveness
    expect(evaluation.residual_risk).toBe('LOW');
  });

  it('blocks security review if OPEN high or critical findings exist', () => {
    const reqWithBlockingFindings: SecurityReviewRequirement = {
      review_id: 'SR_01',
      trigger: 'Deployment de nuevo adapter de comunicaciones',
      required_for: ['communication-hub'],
      reviewer_role: 'SECURITY_LEAD',
      status: 'IN_REVIEW',
      findings: [
        {
          finding_id: 'F_01',
          severity: 'HIGH',
          description: 'Falta de validación de horas de silencio en canal SMS',
          recommendation: 'Aplicar quiet hours validator',
          status: 'OPEN',
        },
      ],
      created_at: '2026-09-20T00:00:00Z',
    };

    const evalBlocking = evaluateSecurityReview(reqWithBlockingFindings);
    expect(evalBlocking.can_pass).toBe(false);
    expect(evalBlocking.blocking_findings.length).toBe(1);

    // Mitigated finding allows review to pass
    const reqMitigated: SecurityReviewRequirement = {
      ...reqWithBlockingFindings,
      findings: [
        {
          ...reqWithBlockingFindings.findings[0],
          status: 'MITIGATED',
        },
      ],
    };

    const evalPassed = evaluateSecurityReview(reqMitigated);
    expect(evalPassed.can_pass).toBe(true);
    expect(evalPassed.blocking_findings.length).toBe(0);
  });
});
