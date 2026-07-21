export interface TeacherRubric {
  id: string;
  user_id: string;
  course_id: string | null;
  title: string;
  criteria: unknown;
  total_score: number;
  status: 'draft' | 'active' | 'archived';
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface PedagogicalReport {
  id: string;
  user_id: string;
  course_id: string;
  student_id: string | null;
  report_type: string;
  title: string;
  period: string | null;
  source_summary: unknown;
  ai_draft_content: string | null;
  teacher_edited_content: string | null;
  status: 'draft' | 'approved' | 'archived';
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface GradingRecord {
  id: string;
  user_id: string;
  course_id: string;
  student_id: string;
  evaluation_id: string;
  submission_id: string | null;
  rubric_id: string | null;
  input_type: string;
  teacher_instructions: string | null;
  ai_draft_feedback: string | null;
  teacher_edited_feedback: string | null;
  suggested_score: number | null;
  approved_score: number | null;
  status: 'draft' | 'reviewed' | 'approved' | 'archived';
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface StudentMemory {
  id: string;
  user_id: string;
  student_id: string;
  ai_draft: string | null;
  teacher_edited_content: string | null;
  status: 'draft' | 'approved' | 'superseded' | 'archived';
  source_window_start: string | null;
  source_window_end: string | null;
  safe_source_references: unknown;
  approved_at: string | null;
  superseded_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface CreateStudentMemoryInput {
  studentId: string;
  sourceWindowStart?: string | null;
  sourceWindowEnd?: string | null;
  sourceRefsJson?: JsonValue | null;
  contentJson: JsonValue;
  teacherEditedContent?: string | null;
}

export interface StudentMemoryInsert {
  user_id: string;
  student_id: string;
  source_window_start?: string | null;
  source_window_end?: string | null;
  safe_source_references?: JsonValue | null;
  content_json: JsonValue;
  teacher_edited_content?: string | null;
  status: "draft";
}
