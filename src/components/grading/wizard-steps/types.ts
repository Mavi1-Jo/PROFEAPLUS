export interface Course {
  id: string;
  name: string;
  level: string | null;
}

export interface Rubric {
  id: string;
  name: string;
  criteria_json: { name: string; description: string; maxPoints: number }[];
}

export interface Student {
  id: string;
  first_name: string;
  last_name: string;
}

export interface AISuggestion {
  suggested_grade: string;
  justification: string;
  strengths: string[];
  improvements: string[];
  feedback_for_student: string;
}

export interface Evaluation {
  id: string;
  title: string;
  courses: { id: string; name: string } | null;
  status: string;
}

export interface SelectedFile {
  name: string;
  type: string;
  base64: string;
}
