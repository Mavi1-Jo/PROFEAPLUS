/**
 * PROFE A+ — Context Provider Registry
 * Frozen Architecture Reference: A00V15R1
 * Canonical Inventory: INVENTORIES/automation_context_provider_registry.json
 */

export type ContextProviderId =
  | 'student_context'
  | 'course_context'
  | 'teacher_context'
  | 'guardian_context'
  | 'curriculum_context'
  | 'report_context';

export interface ContextProviderMetadata {
  provider_id: ContextProviderId;
  boundary_status: string;
  input_reference_ids: string[];
  ownership_scope_requirement: string;
  actor_principal_requirements: string;
  domain_authorization_check: string;
  fields_exposed: string[];
  sensitivity: string;
  background_allowed: boolean;
  cacheability: string;
  domain_service_boundary: string;
  failure_behavior: string;
}

export const CONTEXT_PROVIDER_REGISTRY: Record<ContextProviderId, ContextProviderMetadata> = {
  "student_context": {
    "provider_id": "student_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "student_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_AND_TEACHER_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkStudentBelongsToTeacherCourse",
    "fields_exposed": [
      "student.id",
      "student.full_name",
      "student.grade_level",
      "student.academic_risk_level"
    ],
    "sensitivity": "CONFIDENTIAL_STUDENT_DATA",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION_STEP",
    "domain_service_boundary": "src/lib/domains/academic/student-context-resolver.ts",
    "failure_behavior": "RETURN_NOT_FOUND_HALT_STEP"
  },
  "course_context": {
    "provider_id": "course_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "course_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_AND_TEACHER_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkCourseBelongsToTeacher",
    "fields_exposed": [
      "course.id",
      "course.subject_name",
      "course.grade_level",
      "course.section"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION",
    "domain_service_boundary": "src/lib/domains/academic/course-context-resolver.ts",
    "failure_behavior": "RETURN_NOT_FOUND_HALT_STEP"
  },
  "teacher_context": {
    "provider_id": "teacher_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "teacher_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkTeacherProfileActive",
    "fields_exposed": [
      "teacher.id",
      "teacher.display_name",
      "teacher.auto_draft_opt_in",
      "teacher.notification_preferences"
    ],
    "sensitivity": "INTERNAL_CONFIG",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION",
    "domain_service_boundary": "src/lib/domains/operations/teacher-context-resolver.ts",
    "failure_behavior": "RETURN_NOT_FOUND_HALT_STEP"
  },
  "guardian_context": {
    "provider_id": "guardian_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "student_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_AND_TEACHER_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkStudentBelongsToTeacherCourse",
    "fields_exposed": [
      "guardian.id",
      "guardian.full_name",
      "guardian.contact_status",
      "guardian.preferred_channel"
    ],
    "sensitivity": "CONFIDENTIAL_PII",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION_STEP",
    "domain_service_boundary": "src/lib/domains/operations/guardian-context-resolver.ts",
    "failure_behavior": "RETURN_EMPTY_ALLOW_OPTIONAL_FALLBACK"
  },
  "curriculum_context": {
    "provider_id": "curriculum_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "course_id",
      "plan_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_AND_TEACHER_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkCourseBelongsToTeacher",
    "fields_exposed": [
      "planning.current_unit_title",
      "planning.missing_evaluations_count",
      "planning.learning_objectives"
    ],
    "sensitivity": "INTERNAL_PEDAGOGICAL",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION",
    "domain_service_boundary": "src/lib/domains/planning/curriculum-context-resolver.ts",
    "failure_behavior": "RETURN_EMPTY_ALLOW_OPTIONAL_FALLBACK"
  },
  "report_context": {
    "provider_id": "report_context",
    "boundary_status": "PROPOSED_SERVICE_EXTRACTION",
    "input_reference_ids": [
      "report_id"
    ],
    "ownership_scope_requirement": "MANDATORY_TENANT_AND_TEACHER_MATCH",
    "actor_principal_requirements": "AUTOMATION_EXECUTION_PRINCIPAL",
    "domain_authorization_check": "checkReportBelongsToTeacher",
    "fields_exposed": [
      "report.id",
      "report.period_name",
      "report.report_type",
      "report.status"
    ],
    "sensitivity": "HIGHLY_CONFIDENTIAL",
    "background_allowed": true,
    "cacheability": "PER_EXECUTION_STEP",
    "domain_service_boundary": "src/lib/domains/pedagogy/report-context-resolver.ts",
    "failure_behavior": "RETURN_NOT_FOUND_HALT_STEP"
  }
};

export function getContextProvider(name: ContextProviderId): ContextProviderMetadata | null {
  return CONTEXT_PROVIDER_REGISTRY[name] || null;
}
